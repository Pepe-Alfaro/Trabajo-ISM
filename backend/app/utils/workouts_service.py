from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.exercise import Exercise
from app.db.models.muscle_group import MuscleGroup
from app.db.models.routine import Routine
from app.db.models.routine_exercise import RoutineExercise
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_exercise import WorkoutExercise
from app.db.models.workout_set import WorkoutSet
from app.models.workouts import (
    ActiveWorkoutOut,
    ExerciseSummaryOut,
    MuscleGroupOut,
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


@dataclass
class _RoutineExerciseData:
    exercise: ExerciseSummaryOut
    position: int
    target_sets: int
    target_reps: int
    rest_seconds: int


@dataclass
class _RoutineData:
    name: str
    exercises: list[_RoutineExerciseData]


def _get_routine_for_workout(db: Session, user_id: UUID, routine_id: UUID) -> _RoutineData:
    """Load routine and exercises for starting a workout.

    Adapts seamlessly when Elías's routine helper is available.
    """
    try:
        from app.routines.service import get_routine_for_workout  # type: ignore[import-not-found]

        routine_info = get_routine_for_workout(db, user_id, routine_id)
        exercises = [
            _RoutineExerciseData(
                exercise=ExerciseSummaryOut(
                    id=item.exercise.id,
                    name=item.exercise.name,
                    muscle_group=MuscleGroupOut(
                        id=item.exercise.muscle_group.id,
                        name=item.exercise.muscle_group.name,
                    ),
                    is_bodyweight=item.exercise.is_bodyweight,
                ),
                position=item.position,
                target_sets=item.sets,
                target_reps=item.reps,
                rest_seconds=item.rest_seconds,
            )
            for item in routine_info.exercises
        ]
        return _RoutineData(name=routine_info.name, exercises=exercises)
    except ImportError:
        pass

    routine = db.scalar(
        select(Routine).where(Routine.id == routine_id, Routine.user_id == user_id)
    )
    if routine is None:
        raise AppError(404, "ROUTINE_NOT_FOUND", "Rutina no encontrada")

    rows = db.execute(
        select(RoutineExercise, Exercise, MuscleGroup)
        .join(Exercise, Exercise.id == RoutineExercise.exercise_id)
        .join(MuscleGroup, MuscleGroup.id == Exercise.muscle_group_id)
        .where(RoutineExercise.routine_id == routine.id)
        .order_by(RoutineExercise.position.asc())
    ).all()

    exercises = [
        _RoutineExerciseData(
            exercise=ExerciseSummaryOut(
                id=ex.id,
                name=ex.name,
                muscle_group=MuscleGroupOut(id=mg.id, name=mg.name),
                is_bodyweight=ex.is_bodyweight,
            ),
            position=re.position,
            target_sets=re.sets,
            target_reps=re.reps,
            rest_seconds=re.rest_seconds,
        )
        for re, ex, mg in rows
    ]
    return _RoutineData(name=routine.name, exercises=exercises)


def get_previous_sets(
    db: Session, user_id: UUID, exercise_ids: list[int]
) -> dict[int, list[PreviousSetOut]]:
    """Return completed sets from the most recent finished workout per exercise."""
    result: dict[int, list[PreviousSetOut]] = {ex_id: [] for ex_id in exercise_ids}
    if not exercise_ids:
        return result

    rows = db.execute(
        select(WorkoutExercise.exercise_id, WorkoutExercise.id)
        .join(Workout, Workout.id == WorkoutExercise.workout_id)
        .where(
            Workout.user_id == user_id,
            Workout.status == WorkoutStatus.finished,
            WorkoutExercise.exercise_id.in_(exercise_ids),
        )
        .order_by(Workout.finished_at.desc(), WorkoutExercise.position.asc())
    ).all()

    latest_we_by_exercise: dict[int, UUID] = {}
    for ex_id, we_id in rows:
        if ex_id not in latest_we_by_exercise:
            latest_we_by_exercise[ex_id] = we_id

    if not latest_we_by_exercise:
        return result

    we_to_exercise = {we_id: ex_id for ex_id, we_id in latest_we_by_exercise.items()}
    sets = db.scalars(
        select(WorkoutSet)
        .where(
            WorkoutSet.workout_exercise_id.in_(list(latest_we_by_exercise.values())),
            WorkoutSet.completed.is_(True),
        )
        .order_by(WorkoutSet.set_number.asc())
    ).all()

    for s in sets:
        ex_id = we_to_exercise[s.workout_exercise_id]
        result[ex_id].append(
            PreviousSetOut(
                set_number=s.set_number,
                weight_kg=float(s.weight_kg),
                reps=s.reps,
            )
        )

    return result


def start_workout(db: Session, user_id: UUID, data: WorkoutStartIn) -> WorkoutStartOut:
    """Start a new active workout from a routine or from scratch (CU-10, RF-07)."""
    active = db.scalar(
        select(Workout).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    )
    if active is not None:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "ACTIVE_WORKOUT_EXISTS",
                "message": "Ya existe un entrenamiento activo",
                "active_workout_id": str(active.id),
            },
        )

    routine_data: _RoutineData | None = None
    if data.routine_id is not None:
        routine_data = _get_routine_for_workout(db, user_id, data.routine_id)

    now = datetime.now(UTC)
    workout = Workout(
        user_id=user_id,
        routine_id=data.routine_id,
        routine_name=routine_data.name if routine_data is not None else None,
        status=WorkoutStatus.active,
        started_at=now,
    )
    db.add(workout)
    db.flush()

    exercises_out: list[WorkoutStartExerciseOut] = []
    if routine_data is not None and routine_data.exercises:
        exercise_ids = [item.exercise.id for item in routine_data.exercises]
        previous_by_ex = get_previous_sets(db, user_id, exercise_ids)
        exercises_out = [
            WorkoutStartExerciseOut(
                exercise=item.exercise,
                position=item.position,
                target_sets=item.target_sets,
                target_reps=item.target_reps,
                rest_seconds=item.rest_seconds,
                previous=previous_by_ex.get(item.exercise.id, []),
            )
            for item in routine_data.exercises
        ]

    return WorkoutStartOut(
        id=workout.id,
        routine_id=workout.routine_id,
        routine_name=workout.routine_name,
        started_at=workout.started_at,
        exercises=exercises_out,
    )


def get_active_workout(db: Session, user_id: UUID) -> ActiveWorkoutOut:
    """Return the user's current active workout or raise 404 NO_ACTIVE_WORKOUT (RF-11)."""
    active = db.scalar(
        select(Workout).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    )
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


def _get_exercises_by_ids(db: Session, exercise_ids: list[int]) -> dict[int, Exercise]:
    """Load exercises by ID, using Elías's helper if available."""
    if not exercise_ids:
        return {}

    for module_path in ("app.utils.exercises_service", "app.exercises.service"):
        try:
            module = __import__(module_path, fromlist=["get_exercises_by_ids"])
            helper = getattr(module, "get_exercises_by_ids", None)
            if callable(helper):
                return helper(db, exercise_ids)
        except ImportError:
            continue

    rows = db.scalars(select(Exercise).where(Exercise.id.in_(exercise_ids))).all()
    return {ex.id: ex for ex in rows}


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
    existing_exercises = _get_exercises_by_ids(db, all_exercise_ids)
    missing_ids = [ex_id for ex_id in all_exercise_ids if ex_id not in existing_exercises]
    if missing_ids:
        raise AppError(
            422,
            "EXERCISE_NOT_FOUND",
            f"Ejercicio no encontrado: {missing_ids[0]}",
            field="exercises",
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
            )
            db.add(ws)
            total_completed_sets += 1
            total_volume += weight * s_in.reps

    social_service.deactivate_visibility(db, user_id)
    db.flush()

    return WorkoutFinishOut(
        id=workout.id,
        duration_seconds=duration_seconds,
        exercise_count=len(kept_exercises),
        completed_sets=total_completed_sets,
        total_volume_kg=round(float(total_volume), 2),
        is_shared=workout.shared_session_id is not None,
    )


def discard_workout(db: Session, user_id: UUID, workout_id: UUID) -> None:
    """Discard an active workout and deactivate visibility without touching partner sessions (CU-16)."""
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

    social_service.deactivate_visibility(db, user_id)
    db.delete(workout)
    db.flush()


def cleanup_stale_active_workouts(db: Session, max_age_hours: int = 12) -> int:
    """Delete active workouts older than `max_age_hours` (abandoned sessions)."""
    cutoff = datetime.now(UTC) - timedelta(hours=max_age_hours)
    result = db.execute(
        delete(Workout).where(
            Workout.status == WorkoutStatus.active,
            Workout.started_at < cutoff,
        )
    )
    return int(result.rowcount or 0)
