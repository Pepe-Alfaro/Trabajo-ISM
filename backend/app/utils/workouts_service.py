from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_exercise import WorkoutExercise
from app.db.models.workout_set import WorkoutSet
from app.models.routines import RoutineForWorkout
from app.models.workouts import (
    ActiveWorkoutOut,
    ExerciseSummaryOut,
    MuscleGroupOut,
    PersonalRecordOut,
    PreviousSetOut,
    WorkoutFinishExerciseIn,
    WorkoutFinishIn,
    WorkoutFinishOut,
    WorkoutFinishSetIn,
    WorkoutStartExerciseOut,
    WorkoutStartIn,
    WorkoutStartOut,
)
from app.utils import social_service
from app.utils.exercises import get_exercises_by_ids, usable_in_workout
from app.utils.routines import get_routine_for_workout


def get_previous_sets(
    db: Session, user_id: UUID, exercise_ids: list[int]
) -> dict[int, list[PreviousSetOut]]:
    """Return, for each working set number, the most recent completed set of each exercise."""
    result: dict[int, list[PreviousSetOut]] = {ex_id: [] for ex_id in exercise_ids}
    if not exercise_ids:
        return result

    working = (
        select(
            WorkoutExercise.exercise_id.label("exercise_id"),
            Workout.finished_at.label("finished_at"),
            WorkoutExercise.position.label("position"),
            func.row_number()
            .over(
                partition_by=WorkoutSet.workout_exercise_id,
                order_by=WorkoutSet.set_number.asc(),
            )
            .label("set_number"),
            WorkoutSet.weight_kg.label("weight_kg"),
            WorkoutSet.reps.label("reps"),
        )
        .join(WorkoutExercise, WorkoutExercise.id == WorkoutSet.workout_exercise_id)
        .join(Workout, Workout.id == WorkoutExercise.workout_id)
        .where(
            Workout.user_id == user_id,
            Workout.status == WorkoutStatus.finished,
            WorkoutExercise.exercise_id.in_(exercise_ids),
            WorkoutSet.completed.is_(True),
            WorkoutSet.is_drop.is_(False),
        )
        .subquery()
    )
    rank = (
        func.row_number()
        .over(
            partition_by=(working.c.exercise_id, working.c.set_number),
            order_by=(working.c.finished_at.desc(), working.c.position.asc()),
        )
        .label("rank")
    )
    ranked = select(
        working.c.exercise_id,
        working.c.set_number,
        working.c.weight_kg,
        working.c.reps,
        rank,
    ).subquery()
    rows = db.execute(
        select(ranked.c.exercise_id, ranked.c.set_number, ranked.c.weight_kg, ranked.c.reps)
        .where(ranked.c.rank == 1)
        .order_by(ranked.c.exercise_id, ranked.c.set_number)
    ).all()

    for row in rows:
        result[row.exercise_id].append(
            PreviousSetOut(
                set_number=row.set_number,
                weight_kg=float(row.weight_kg),
                reps=row.reps,
            )
        )

    return result


def _get_active(db: Session, user_id: UUID) -> Workout | None:
    return db.scalar(
        select(Workout).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    )


def _active_workout_exists(active: Workout | None) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail={
            "code": "ACTIVE_WORKOUT_EXISTS",
            "message": "Ya existe un entrenamiento activo",
            "active_workout_id": str(active.id) if active is not None else None,
        },
    )


def build_start_out(
    db: Session, user_id: UUID, workout: Workout, routine: RoutineForWorkout | None
) -> WorkoutStartOut:
    exercises_out: list[WorkoutStartExerciseOut] = []
    if routine is not None and routine.exercises:
        exercise_ids = [item.exercise_id for item in routine.exercises]
        previous_by_ex = get_previous_sets(db, user_id, exercise_ids)
        exercises_out = [
            WorkoutStartExerciseOut(
                exercise=ExerciseSummaryOut(
                    id=item.exercise_id,
                    name=item.exercise_name,
                    muscle_group=MuscleGroupOut(
                        id=item.muscle_group.id, name=item.muscle_group.name
                    ),
                    is_bodyweight=item.is_bodyweight,
                    equipment=item.equipment,
                ),
                position=item.position,
                target_sets=item.sets,
                target_reps=item.reps,
                rest_seconds=item.rest_seconds,
                previous=previous_by_ex.get(item.exercise_id, []),
            )
            for item in routine.exercises
        ]

    return WorkoutStartOut(
        id=workout.id,
        routine_id=workout.routine_id,
        routine_name=workout.routine_name,
        started_at=workout.started_at,
        exercises=exercises_out,
    )


def start_workout(db: Session, user_id: UUID, data: WorkoutStartIn) -> WorkoutStartOut:
    """Start a new active workout from a routine or from scratch (CU-10, RF-07)."""
    active = _get_active(db, user_id)
    if active is not None:
        raise _active_workout_exists(active)

    routine = (
        get_routine_for_workout(db, user_id, data.routine_id)
        if data.routine_id is not None
        else None
    )

    now = datetime.now(UTC)
    workout = Workout(
        user_id=user_id,
        routine_id=data.routine_id,
        routine_name=routine.name if routine is not None else None,
        status=WorkoutStatus.active,
        started_at=now,
    )
    try:
        with db.begin_nested():
            db.add(workout)
            db.flush()
    except IntegrityError as exc:
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
        if constraint != "uq_workouts_user_id_active":
            raise
        raise _active_workout_exists(_get_active(db, user_id)) from exc

    social_service.attach_workout(db, user_id, workout.id)
    return build_start_out(db, user_id, workout, routine)


def get_active_workout(db: Session, user_id: UUID) -> ActiveWorkoutOut:
    """Return the user's current active workout or raise 404 NO_ACTIVE_WORKOUT (RF-11)."""
    active = _get_active(db, user_id)
    if active is None:
        raise AppError(404, "NO_ACTIVE_WORKOUT", "No hay ningún entrenamiento activo")
    return ActiveWorkoutOut.model_validate(active)


def parse_exercise_ids(raw: str) -> list[int]:
    """Parse and validate a comma-separated list of up to 50 positive exercise IDs."""
    stripped = raw.strip()
    if not stripped:
        return []

    parts = [part.strip() for part in stripped.split(",")]
    if len(parts) > 50:
        raise ValueError("Máximo 50 ejercicios por llamada")

    ids: list[int] = []
    for part in parts:
        if not part:
            raise ValueError("La lista de exercise_ids contiene elementos vacíos")
        try:
            ex_id = int(part)
        except ValueError as exc:
            raise ValueError(f"ID de ejercicio inválido: {part}") from exc
        if ex_id < 1:
            raise ValueError(f"ID de ejercicio inválido: {ex_id}")
        ids.append(ex_id)

    return list(dict.fromkeys(ids))


def _build_finish_summary_from_db(db: Session, workout: Workout) -> WorkoutFinishOut:
    """Compute the finish summary from an already-finished workout in DB (idempotency)."""
    exercise_count = (
        db.scalar(
            select(func.count(WorkoutExercise.id)).where(WorkoutExercise.workout_id == workout.id)
        )
        or 0
    )
    completed_sets, total_volume = db.execute(
        select(
            func.count(WorkoutSet.id),
            func.coalesce(func.sum(WorkoutSet.weight_kg * WorkoutSet.reps), 0),
        )
        .join(WorkoutExercise, WorkoutExercise.id == WorkoutSet.workout_exercise_id)
        .where(
            WorkoutExercise.workout_id == workout.id,
            WorkoutSet.completed.is_(True),
        )
    ).one()

    return WorkoutFinishOut(
        id=workout.id,
        duration_seconds=workout.duration_seconds or 0,
        exercise_count=int(exercise_count),
        completed_sets=int(completed_sets),
        total_volume_kg=round(float(total_volume), 2),
        is_shared=workout.shared_session_id is not None,
    )


def _previous_best(db: Session, user_id: UUID, exercise_id: int, workout_id: UUID) -> tuple[Decimal, int] | None:
    row = db.execute(
        select(WorkoutSet.weight_kg, WorkoutSet.reps)
        .join(WorkoutExercise, WorkoutExercise.id == WorkoutSet.workout_exercise_id)
        .join(Workout, Workout.id == WorkoutExercise.workout_id)
        .where(
            Workout.user_id == user_id,
            Workout.id != workout_id,
            Workout.status == WorkoutStatus.finished,
            WorkoutExercise.exercise_id == exercise_id,
            WorkoutSet.completed.is_(True),
        )
        .order_by(WorkoutSet.weight_kg.desc(), WorkoutSet.reps.desc())
        .limit(1)
    ).first()
    return (row.weight_kg, row.reps) if row is not None else None


def _personal_records(
    db: Session,
    user_id: UUID,
    workout_id: UUID,
    kept_exercises: list[tuple[WorkoutFinishExerciseIn, list[WorkoutFinishSetIn]]],
    names: dict[int, str],
) -> list[PersonalRecordOut]:
    best_by_exercise: dict[int, tuple[Decimal, int]] = {}
    for ex_in, completed_sets in kept_exercises:
        for s_in in completed_sets:
            assert s_in.weight_kg is not None and s_in.reps is not None
            candidate = (s_in.weight_kg.quantize(Decimal("0.01")), s_in.reps)
            current = best_by_exercise.get(ex_in.exercise_id)
            if current is None or candidate > current:
                best_by_exercise[ex_in.exercise_id] = candidate

    records: list[PersonalRecordOut] = []
    for exercise_id, best in best_by_exercise.items():
        if best[0] <= 0:
            continue
        previous = _previous_best(db, user_id, exercise_id, workout_id)
        if previous is None or best <= (previous[0], previous[1]):
            continue
        records.append(
            PersonalRecordOut(
                exercise_id=exercise_id,
                exercise_name=names.get(exercise_id, ""),
                weight_kg=float(best[0]),
                reps=best[1],
            )
        )
    return records


def finish_workout(
    db: Session, user_id: UUID, workout_id: UUID, data: WorkoutFinishIn
) -> WorkoutFinishOut:
    """Finish an active workout, persist completed sets, and deactivate visibility (CU-15)."""
    workout = db.scalar(
        select(Workout)
        .where(Workout.id == workout_id, Workout.user_id == user_id)
        .with_for_update()
    )
    if workout is None:
        raise AppError(404, "WORKOUT_NOT_FOUND", "Entrenamiento no encontrado")

    if workout.status == WorkoutStatus.finished:
        return _build_finish_summary_from_db(db, workout)

    started_at = (
        workout.started_at.replace(tzinfo=UTC)
        if workout.started_at.tzinfo is None
        else workout.started_at.astimezone(UTC)
    )
    now = datetime.now(UTC)
    if data.finished_at > now + timedelta(minutes=5):
        raise AppError(
            422,
            "INVALID_FINISHED_AT",
            "La fecha de finalización no puede estar en el futuro",
            field="finished_at",
        )
    if data.finished_at < started_at:
        raise AppError(
            422,
            "INVALID_FINISHED_AT",
            "La fecha de finalización no puede ser anterior al inicio",
            field="finished_at",
        )

    kept_exercises: list[tuple[WorkoutFinishExerciseIn, list[WorkoutFinishSetIn]]] = []
    for ex in data.exercises:
        completed = [s for s in ex.sets if s.completed]
        if completed:
            kept_exercises.append((ex, completed))

    if not kept_exercises:
        raise AppError(
            422,
            "WORKOUT_EMPTY",
            "El entrenamiento debe tener al menos una serie completada",
        )

    all_exercise_ids = list(dict.fromkeys(ex.exercise_id for ex in data.exercises))
    existing_exercises = get_exercises_by_ids(db, all_exercise_ids, usable_in_workout(user_id))
    missing_ids = [ex_id for ex_id in all_exercise_ids if ex_id not in existing_exercises]
    if missing_ids:
        raise AppError(
            422,
            "EXERCISE_NOT_FOUND",
            f"Ejercicio no encontrado: {missing_ids[0]}",
            field="exercises",
        )

    records = _personal_records(
        db,
        user_id,
        workout.id,
        kept_exercises,
        {ex_id: ex.name for ex_id, ex in existing_exercises.items()},
    )

    duration_seconds = int((data.finished_at - started_at).total_seconds())
    workout.status = WorkoutStatus.finished
    workout.finished_at = data.finished_at
    workout.duration_seconds = duration_seconds

    total_completed_sets = 0
    total_volume = Decimal("0.00")

    for ex_in, completed_sets in kept_exercises:
        we = WorkoutExercise(
            workout_id=workout.id,
            exercise_id=ex_in.exercise_id,
            position=ex_in.position,
            rest_seconds=ex_in.rest_seconds,
        )
        db.add(we)
        db.flush()

        for s_in in completed_sets:
            assert s_in.weight_kg is not None and s_in.reps is not None
            weight = s_in.weight_kg.quantize(Decimal("0.01"))
            ws = WorkoutSet(
                workout_exercise_id=we.id,
                set_number=s_in.set_number,
                weight_kg=weight,
                reps=s_in.reps,
                completed=True,
                is_drop=s_in.is_drop,
            )
            db.add(ws)
            total_completed_sets += 1
            total_volume += weight * s_in.reps

    social_service.detach_workout(db, user_id)
    db.flush()

    return WorkoutFinishOut(
        id=workout.id,
        duration_seconds=duration_seconds,
        exercise_count=len(kept_exercises),
        completed_sets=total_completed_sets,
        total_volume_kg=round(float(total_volume), 2),
        is_shared=workout.shared_session_id is not None,
        records=records,
    )


def discard_workout(db: Session, user_id: UUID, workout_id: UUID) -> None:
    """Discard an active workout without touching partner sessions (CU-16)."""
    workout = db.scalar(
        select(Workout)
        .where(Workout.id == workout_id, Workout.user_id == user_id)
        .with_for_update()
    )
    if workout is None:
        raise AppError(404, "WORKOUT_NOT_FOUND", "Entrenamiento no encontrado")
    if workout.status == WorkoutStatus.finished:
        raise AppError(
            409,
            "WORKOUT_FINISHED",
            "No se puede descartar un entrenamiento ya finalizado",
        )

    social_service.detach_workout(db, user_id)
    db.delete(workout)
    db.flush()


def cleanup_stale_active_workouts(db: Session, max_age_hours: int = 12) -> int:
    """Delete active workouts older than `max_age_hours` (abandoned sessions)."""
    cutoff = datetime.now(UTC) - timedelta(hours=max_age_hours)
    stale = (Workout.status == WorkoutStatus.active, Workout.started_at < cutoff)
    for user_id in db.scalars(select(Workout.user_id).where(*stale)).all():
        social_service.detach_workout(db, user_id)
    result = db.execute(delete(Workout).where(*stale))
    return int(result.rowcount or 0)
