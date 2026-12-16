from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import ColumnElement, case, delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import Exercise, MuscleGroup, RoutineExercise, SharedSession, WorkoutExercise
from app.models.exercises import (
    BODYWEIGHT_EQUIPMENT,
    ExerciseCreate,
    ExerciseDetail,
    ExerciseListResponse,
    ExerciseSummary,
    MuscleGroupOut,
)
from app.utils.search import accent_insensitive_contains, accent_insensitive_equals

NAME_TAKEN = AppError(409, "EXERCISE_NAME_TAKEN", "Ya existe un ejercicio con ese nombre", "name")


def visible_to(user_id: UUID) -> ColumnElement[bool]:
    return or_(Exercise.is_custom.is_(False), Exercise.user_id == user_id)


def usable_in_workout(user_id: UUID) -> ColumnElement[bool]:
    partners = select(
        case(
            (SharedSession.user_a_id == user_id, SharedSession.user_b_id),
            else_=SharedSession.user_a_id,
        )
    ).where(or_(SharedSession.user_a_id == user_id, SharedSession.user_b_id == user_id))
    return or_(visible_to(user_id), Exercise.user_id.in_(partners))


def create_custom_exercise(db: Session, user_id: UUID, body: ExerciseCreate) -> ExerciseSummary:
    muscle_group = db.get(MuscleGroup, body.muscle_group_id)
    if muscle_group is None:
        raise AppError(422, "MUSCLE_GROUP_NOT_FOUND", "Elige un grupo muscular", "muscle_group_id")
    taken = select(Exercise.id).where(
        visible_to(user_id), accent_insensitive_equals(Exercise.name, body.name)
    )
    if db.scalar(taken.limit(1)) is not None:
        raise NAME_TAKEN
    exercise = Exercise(
        name=body.name,
        muscle_group_id=muscle_group.id,
        equipment=body.equipment,
        is_bodyweight=body.equipment in BODYWEIGHT_EQUIPMENT,
        is_custom=True,
        user_id=user_id,
    )
    db.add(exercise)
    try:
        db.flush()
    except IntegrityError as exc:
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
        if constraint == "uq_exercises_user_id_name_lower":
            raise NAME_TAKEN from exc
        raise
    db.refresh(exercise)
    return _summary(exercise, muscle_group)


def delete_unused_orphans(db: Session) -> None:
    db.execute(
        delete(Exercise).where(
            Exercise.is_custom.is_(True),
            Exercise.user_id.is_(None),
            ~select(WorkoutExercise.id).where(WorkoutExercise.exercise_id == Exercise.id).exists(),
            ~select(RoutineExercise.id).where(RoutineExercise.exercise_id == Exercise.id).exists(),
        )
    )


def _summary(exercise: Exercise, muscle_group: MuscleGroup) -> ExerciseSummary:
    return ExerciseSummary(
        id=exercise.id,
        name=exercise.name,
        muscle_group=MuscleGroupOut.model_validate(muscle_group),
        equipment=exercise.equipment,
        is_bodyweight=exercise.is_bodyweight,
        is_custom=exercise.is_custom,
    )


def list_muscle_groups(db: Session) -> list[MuscleGroupOut]:
    """Return all muscle groups ordered by id."""
    rows = db.scalars(select(MuscleGroup).order_by(MuscleGroup.id.asc())).all()
    return [MuscleGroupOut.model_validate(row) for row in rows]


def search_exercises(
    db: Session,
    user_id: UUID,
    *,
    q: str | None = None,
    muscle_group_id: int | None = None,
    limit: int = 50,
    offset: int = 0,
) -> ExerciseListResponse:
    """Search exercises by optional query and muscle group with pagination."""
    filters = [visible_to(user_id)]
    if q is not None and q.strip():
        filters.append(accent_insensitive_contains(Exercise.name, q))
    if muscle_group_id is not None:
        filters.append(Exercise.muscle_group_id == muscle_group_id)

    total = db.scalar(select(func.count()).select_from(Exercise).where(*filters)) or 0

    stmt = (
        select(Exercise, MuscleGroup)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(*filters)
        .order_by(Exercise.is_custom.desc(), Exercise.name.asc(), Exercise.id.asc())
        .limit(limit)
        .offset(offset)
    )
    rows = db.execute(stmt).all()
    items = [_summary(exercise, muscle_group) for exercise, muscle_group in rows]
    return ExerciseListResponse(items=items, total=total)


def get_exercise_detail(db: Session, user_id: UUID, exercise_id: int) -> ExerciseDetail:
    """Return full details for a single exercise or raise 404."""
    row = db.execute(
        select(Exercise, MuscleGroup)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(Exercise.id == exercise_id, visible_to(user_id))
    ).first()
    if row is None:
        raise AppError(404, "EXERCISE_NOT_FOUND", "Ejercicio no encontrado")
    exercise, muscle_group = row
    return ExerciseDetail(
        **_summary(exercise, muscle_group).model_dump(), description=exercise.description
    )


def get_exercises_by_ids(
    db: Session, ids: Sequence[int], *filters: ColumnElement[bool]
) -> dict[int, Exercise]:
    """Return a mapping of exercise_id to Exercise for the requested IDs."""
    unique_ids = set(ids)
    if not unique_ids:
        return {}
    exercises = db.scalars(select(Exercise).where(Exercise.id.in_(unique_ids), *filters)).all()
    return {exercise.id: exercise for exercise in exercises}
