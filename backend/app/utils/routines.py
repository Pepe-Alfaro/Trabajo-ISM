from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import Exercise, MuscleGroup, Routine, RoutineExercise
from app.models.exercises import MuscleGroupOut
from app.models.routines import (
    RoutineDetail,
    RoutineExerciseInput,
    RoutineExerciseOut,
    RoutineExerciseSummary,
    RoutineForWorkout,
    RoutineListItem,
    RoutineUpsert,
    RoutineWorkoutExercise,
)
from app.utils.exercises import get_exercises_by_ids, visible_to

ROUTINE_NAME_CONSTRAINT = "uq_routines_user_id_name_lower"


def _routine_name_taken_error() -> AppError:
    return AppError(409, "ROUTINE_NAME_TAKEN", "Ya tienes una rutina con ese nombre", "name")


def _get_user_routine(db: Session, user_id: UUID, routine_id: UUID) -> Routine:
    routine = db.scalar(
        select(Routine).where(Routine.id == routine_id, Routine.user_id == user_id)
    )
    if routine is None:
        raise AppError(404, "ROUTINE_NOT_FOUND", "Rutina no encontrada")
    return routine


def _validate_routine_exercises(
    db: Session, user_id: UUID, items: list[RoutineExerciseInput]
) -> None:
    if not items:
        raise AppError(
            422,
            "ROUTINE_EMPTY",
            "La rutina debe tener al menos un ejercicio",
            "exercises",
        )
    requested_ids = [item.exercise_id for item in items]
    found = get_exercises_by_ids(db, requested_ids, visible_to(user_id))
    if len(found) != len(set(requested_ids)):
        raise AppError(
            422,
            "EXERCISE_NOT_FOUND",
            "Alguno de los ejercicios no existe",
            "exercises",
        )


def _ensure_name_available(
    db: Session, user_id: UUID, name: str, exclude_id: UUID | None = None
) -> None:
    filters = [Routine.user_id == user_id, func.lower(Routine.name) == name.lower()]
    if exclude_id is not None:
        filters.append(Routine.id != exclude_id)
    if db.scalar(select(Routine.id).where(*filters)) is not None:
        raise _routine_name_taken_error()


def _flush_or_handle_name_conflict(db: Session) -> None:
    try:
        db.flush()
    except IntegrityError as exc:
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
        if constraint == ROUTINE_NAME_CONSTRAINT:
            raise _routine_name_taken_error() from exc
        raise


def _insert_routine_exercises(
    db: Session, routine_id: UUID, items: list[RoutineExerciseInput]
) -> None:
    for position, item in enumerate(items):
        db.add(
            RoutineExercise(
                routine_id=routine_id,
                exercise_id=item.exercise_id,
                position=position,
                sets=item.sets,
                reps=item.reps,
                rest_seconds=item.rest_seconds,
            )
        )
    db.flush()


def _fetch_routine_exercise_rows(db: Session, routine_id: UUID):
    stmt = (
        select(RoutineExercise, Exercise, MuscleGroup)
        .join(Exercise, RoutineExercise.exercise_id == Exercise.id)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(RoutineExercise.routine_id == routine_id)
        .order_by(RoutineExercise.position.asc())
    )
    return db.execute(stmt).all()


def _build_routine_detail(db: Session, routine: Routine) -> RoutineDetail:
    rows = _fetch_routine_exercise_rows(db, routine.id)
    exercises = [
        RoutineExerciseOut(
            id=re.id,
            position=re.position,
            sets=re.sets,
            reps=re.reps,
            rest_seconds=re.rest_seconds,
            exercise=RoutineExerciseSummary(
                id=exercise.id,
                name=exercise.name,
                muscle_group=MuscleGroupOut.model_validate(muscle_group),
                is_bodyweight=exercise.is_bodyweight,
            ),
        )
        for re, exercise, muscle_group in rows
    ]
    return RoutineDetail(
        id=routine.id,
        name=routine.name,
        created_at=routine.created_at,
        updated_at=routine.updated_at,
        exercises=exercises,
    )


def list_routines(db: Session, user_id: UUID) -> list[RoutineListItem]:
    """Return all routines owned by the user ordered by updated_at DESC."""
    routines = db.scalars(
        select(Routine)
        .where(Routine.user_id == user_id)
        .order_by(Routine.updated_at.desc(), Routine.created_at.desc())
    ).all()
    if not routines:
        return []

    routine_ids = [routine.id for routine in routines]
    rows = db.execute(
        select(RoutineExercise.routine_id, MuscleGroup.name)
        .join(Exercise, RoutineExercise.exercise_id == Exercise.id)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(RoutineExercise.routine_id.in_(routine_ids))
        .order_by(RoutineExercise.position.asc())
    ).all()

    counts: dict[UUID, int] = {rid: 0 for rid in routine_ids}
    groups: dict[UUID, list[str]] = {rid: [] for rid in routine_ids}
    for rid, group_name in rows:
        counts[rid] += 1
        if group_name not in groups[rid]:
            groups[rid].append(group_name)

    return [
        RoutineListItem(
            id=routine.id,
            name=routine.name,
            exercise_count=counts[routine.id],
            muscle_groups=groups[routine.id],
            updated_at=routine.updated_at,
        )
        for routine in routines
    ]


def create_routine(db: Session, user_id: UUID, body: RoutineUpsert) -> RoutineDetail:
    """Create a new routine with ordered exercises in a single transaction."""
    _validate_routine_exercises(db, user_id, body.exercises)
    _ensure_name_available(db, user_id, body.name)

    routine = Routine(user_id=user_id, name=body.name)
    db.add(routine)
    _flush_or_handle_name_conflict(db)
    _insert_routine_exercises(db, routine.id, body.exercises)
    db.refresh(routine)
    return _build_routine_detail(db, routine)


def get_routine(db: Session, user_id: UUID, routine_id: UUID) -> RoutineDetail:
    """Return routine detail if owned by the user, otherwise raise 404."""
    routine = _get_user_routine(db, user_id, routine_id)
    return _build_routine_detail(db, routine)


def update_routine(
    db: Session, user_id: UUID, routine_id: UUID, body: RoutineUpsert
) -> RoutineDetail:
    """Replace a routine's name and exercises in a single transaction."""
    routine = _get_user_routine(db, user_id, routine_id)
    _validate_routine_exercises(db, user_id, body.exercises)
    _ensure_name_available(db, user_id, body.name, exclude_id=routine.id)

    routine.name = body.name
    routine.updated_at = func.now()
    _flush_or_handle_name_conflict(db)

    db.execute(delete(RoutineExercise).where(RoutineExercise.routine_id == routine.id))
    db.flush()
    _insert_routine_exercises(db, routine.id, body.exercises)
    db.refresh(routine)
    return _build_routine_detail(db, routine)


def delete_routine(db: Session, user_id: UUID, routine_id: UUID) -> None:
    """Delete a routine owned by the user, preserving past workout history."""
    routine = _get_user_routine(db, user_id, routine_id)
    db.delete(routine)
    db.flush()


def get_routine_for_workout(db: Session, user_id: UUID, routine_id: UUID) -> RoutineForWorkout:
    """Public contract for workouts module: return routine config or raise 404."""
    routine = _get_user_routine(db, user_id, routine_id)
    rows = _fetch_routine_exercise_rows(db, routine.id)
    exercises = [
        RoutineWorkoutExercise(
            position=re.position,
            sets=re.sets,
            reps=re.reps,
            rest_seconds=re.rest_seconds,
            exercise_id=exercise.id,
            exercise_name=exercise.name,
            muscle_group=MuscleGroupOut.model_validate(muscle_group),
            is_bodyweight=exercise.is_bodyweight,
            equipment=exercise.equipment,
        )
        for re, exercise, muscle_group in rows
    ]
    return RoutineForWorkout(id=routine.id, name=routine.name, exercises=exercises)
