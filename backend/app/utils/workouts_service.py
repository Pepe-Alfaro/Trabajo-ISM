from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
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
    ExerciseSummaryOut,
    MuscleGroupOut,
    PreviousSetOut,
    WorkoutStartExerciseOut,
    WorkoutStartIn,
    WorkoutStartOut,
)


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
