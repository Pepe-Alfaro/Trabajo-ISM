from datetime import UTC
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import (
    Exercise,
    MuscleGroup,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.exercises import MuscleGroupOut
from app.models.progress import (
    ExerciseProgressResponse,
    ProgressExerciseBrief,
    ProgressExerciseItem,
    ProgressMuscleGroup,
    ProgressPoint,
)
from app.utils.search import accent_insensitive_contains


def list_progress_exercises(
    db: Session, user_id: UUID, q: str | None = None
) -> list[ProgressMuscleGroup]:
    """Return exercises done in finished workouts grouped by muscle group."""
    filters = [
        Workout.user_id == user_id,
        Workout.status == WorkoutStatus.finished,
        WorkoutSet.completed.is_(True),
    ]
    if q is not None and q.strip():
        filters.append(accent_insensitive_contains(Exercise.name, q))

    done_at_expr = func.coalesce(Workout.finished_at, Workout.started_at)
    stmt = (
        select(
            MuscleGroup.id.label("mg_id"),
            MuscleGroup.name.label("mg_name"),
            Exercise.id.label("ex_id"),
            Exercise.name.label("ex_name"),
            func.count(func.distinct(Workout.id)).label("sessions"),
            func.max(done_at_expr).label("last_done_at"),
        )
        .select_from(WorkoutSet)
        .join(WorkoutExercise, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .join(Workout, WorkoutExercise.workout_id == Workout.id)
        .join(Exercise, WorkoutExercise.exercise_id == Exercise.id)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(*filters)
        .group_by(MuscleGroup.id, MuscleGroup.name, Exercise.id, Exercise.name)
        .order_by(MuscleGroup.id.asc(), Exercise.name.asc())
    )
    rows = db.execute(stmt).all()

    grouped: dict[int, ProgressMuscleGroup] = {}
    for row in rows:
        if row.mg_id not in grouped:
            grouped[row.mg_id] = ProgressMuscleGroup(
                muscle_group=MuscleGroupOut(id=row.mg_id, name=row.mg_name),
                exercises=[],
            )
        grouped[row.mg_id].exercises.append(
            ProgressExerciseItem(
                id=row.ex_id,
                name=row.ex_name,
                sessions=row.sessions,
                last_done_at=row.last_done_at,
            )
        )
    return list(grouped.values())


def estimate_one_rep_max(weight_kg: float, reps: int) -> float:
    if reps <= 0 or weight_kg <= 0:
        return 0.0
    if reps == 1:
        return weight_kg
    return weight_kg * (1 + reps / 30)


def get_exercise_progress(
    db: Session, user_id: UUID, exercise_id: int
) -> ExerciseProgressResponse:
    """Return the per-session progression of an exercise across finished workouts."""
    exercise = db.get(Exercise, exercise_id)
    if exercise is None:
        raise AppError(404, "EXERCISE_NOT_FOUND", "Ejercicio no encontrado")

    done_at_expr = func.coalesce(Workout.finished_at, Workout.started_at)
    stmt = (
        select(
            Workout.id.label("workout_id"),
            done_at_expr.label("done_at"),
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
        )
        .select_from(WorkoutSet)
        .join(WorkoutExercise, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .join(Workout, WorkoutExercise.workout_id == Workout.id)
        .where(
            Workout.user_id == user_id,
            Workout.status == WorkoutStatus.finished,
            WorkoutExercise.exercise_id == exercise_id,
            WorkoutSet.completed.is_(True),
        )
        .order_by(done_at_expr.asc(), Workout.started_at.asc(), WorkoutSet.set_number.asc())
    )
    rows = db.execute(stmt).all()
    if not rows and exercise.is_custom and exercise.user_id != user_id:
        raise AppError(404, "EXERCISE_NOT_FOUND", "Ejercicio no encontrado")

    sessions: dict[UUID, dict] = {}
    for row in rows:
        weight = float(row.weight_kg or 0)
        reps = int(row.reps or 0)
        session = sessions.setdefault(
            row.workout_id,
            {"done_at": row.done_at, "max": 0.0, "volume": 0.0, "best": None},
        )
        session["max"] = max(session["max"], weight)
        session["volume"] += weight * reps
        one_rm = estimate_one_rep_max(weight, reps)
        best = session["best"]
        if best is None or (one_rm, weight, reps) > (best[2], best[0], best[1]):
            session["best"] = (weight, reps, one_rm)

    points = [
        ProgressPoint(
            workout_id=workout_id,
            date=session["done_at"].astimezone(UTC).date(),
            max_weight_kg=session["max"],
            best_set_weight_kg=session["best"][0],
            best_set_reps=session["best"][1],
            estimated_1rm_kg=round(session["best"][2], 1),
            volume_kg=round(session["volume"], 2),
        )
        for workout_id, session in sessions.items()
    ]

    if points:
        best_kg = max(point.max_weight_kg for point in points)
        last_kg = points[-1].max_weight_kg
        has_weight_data = any(point.max_weight_kg > 0 for point in points)
    else:
        best_kg = None
        last_kg = None
        has_weight_data = False

    return ExerciseProgressResponse(
        exercise=ProgressExerciseBrief(id=exercise.id, name=exercise.name),
        points=points,
        best_kg=best_kg,
        last_kg=last_kg,
        has_weight_data=has_weight_data,
    )
