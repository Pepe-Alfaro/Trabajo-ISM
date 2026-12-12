from collections import defaultdict
from uuid import UUID

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import (
    Exercise,
    MuscleGroup,
    SharedSession,
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.exercises import MuscleGroupOut
from app.models.history import (
    HistoryExerciseBrief,
    HistoryExerciseDetail,
    HistoryListResponse,
    HistorySetOut,
    HistoryWorkoutDetail,
    HistoryWorkoutItem,
    SharedWithOut,
)


def list_history(db: Session, user_id: UUID, limit: int = 20, offset: int = 0) -> HistoryListResponse:
    """Return paginated finished workouts for the user with aggregated volume."""
    base_filter = (Workout.user_id == user_id, Workout.status == WorkoutStatus.finished)
    total = db.scalar(select(func.count()).select_from(Workout).where(*base_filter)) or 0

    completed_sets_expr = func.count(
        case((WorkoutSet.completed.is_(True), WorkoutSet.id))
    )
    volume_expr = func.coalesce(
        func.sum(
            case(
                (WorkoutSet.completed.is_(True), WorkoutSet.weight_kg * WorkoutSet.reps),
                else_=0,
            )
        ),
        0,
    )

    stmt = (
        select(
            Workout.id,
            Workout.routine_name,
            Workout.started_at,
            Workout.duration_seconds,
            Workout.shared_session_id,
            func.count(func.distinct(WorkoutExercise.id)).label("exercise_count"),
            completed_sets_expr.label("completed_sets"),
            volume_expr.label("total_volume_kg"),
        )
        .outerjoin(WorkoutExercise, WorkoutExercise.workout_id == Workout.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(*base_filter)
        .group_by(Workout.id)
        .order_by(Workout.finished_at.desc(), Workout.started_at.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = db.execute(stmt).all()
    items = [
        HistoryWorkoutItem(
            id=row.id,
            routine_name=row.routine_name,
            started_at=row.started_at,
            duration_seconds=row.duration_seconds or 0,
            exercise_count=row.exercise_count,
            completed_sets=row.completed_sets,
            total_volume_kg=float(row.total_volume_kg),
            is_shared=row.shared_session_id is not None,
        )
        for row in rows
    ]
    return HistoryListResponse(items=items, total=total)


def _resolve_shared_with(
    db: Session, user_id: UUID, shared_session_id: UUID | None
) -> SharedWithOut | None:
    if shared_session_id is None:
        return None
    session = db.get(SharedSession, shared_session_id)
    if session is None:
        return SharedWithOut(user_id=None, username="Usuario eliminado")
    partner_id = session.user_b_id if session.user_a_id == user_id else session.user_a_id
    if partner_id is None:
        return SharedWithOut(user_id=None, username="Usuario eliminado")
    partner_username = db.scalar(select(User.username).where(User.id == partner_id))
    if partner_username is None:
        return SharedWithOut(user_id=None, username="Usuario eliminado")
    return SharedWithOut(user_id=partner_id, username=partner_username)


def get_workout_detail(db: Session, user_id: UUID, workout_id: UUID) -> HistoryWorkoutDetail:
    """Return full details for a finished workout belonging to the user."""
    workout = db.scalar(
        select(Workout).where(
            Workout.id == workout_id,
            Workout.user_id == user_id,
            Workout.status == WorkoutStatus.finished,
        )
    )
    if workout is None:
        raise AppError(404, "WORKOUT_NOT_FOUND", "Entrenamiento no encontrado")

    shared_with = _resolve_shared_with(db, user_id, workout.shared_session_id)

    we_rows = db.execute(
        select(WorkoutExercise, Exercise, MuscleGroup)
        .join(Exercise, WorkoutExercise.exercise_id == Exercise.id)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(WorkoutExercise.workout_id == workout.id)
        .order_by(WorkoutExercise.position.asc())
    ).all()

    we_ids = [we.id for we, _, _ in we_rows]
    sets_by_we: dict[UUID, list[HistorySetOut]] = defaultdict(list)
    if we_ids:
        set_rows = db.scalars(
            select(WorkoutSet)
            .where(WorkoutSet.workout_exercise_id.in_(we_ids))
            .order_by(WorkoutSet.set_number.asc())
        ).all()
        for ws in set_rows:
            sets_by_we[ws.workout_exercise_id].append(
                HistorySetOut(
                    set_number=ws.set_number,
                    weight_kg=float(ws.weight_kg),
                    reps=ws.reps,
                    completed=ws.completed,
                    is_drop=ws.is_drop,
                )
            )

    exercises = [
        HistoryExerciseDetail(
            position=we.position,
            exercise=HistoryExerciseBrief(
                id=exercise.id,
                name=exercise.name,
                muscle_group=MuscleGroupOut.model_validate(muscle_group),
            ),
            sets=sets_by_we[we.id],
        )
        for we, exercise, muscle_group in we_rows
    ]

    return HistoryWorkoutDetail(
        id=workout.id,
        routine_name=workout.routine_name,
        started_at=workout.started_at,
        finished_at=workout.finished_at or workout.started_at,
        duration_seconds=workout.duration_seconds or 0,
        shared_with=shared_with,
        exercises=exercises,
    )
