from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.shared_session import SharedSession
from app.db.models.user import User
from app.db.models.workout import Workout, WorkoutStatus
from app.models.auth import avatar_url_for
from app.models.social import (
    LiveExerciseIn,
    LiveProgressIn,
    PartnerProgressOut,
    RequestUserOut,
    SharedSessionOut,
    SharedSessionStatusOut,
)


def _active_workout(db: Session, user_id: UUID) -> Workout | None:
    return db.scalar(
        select(Workout).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    )


def _partner_id(session: SharedSession, user_id: UUID) -> UUID | None:
    return session.user_b_id if session.user_a_id == user_id else session.user_a_id


def update_live_progress(db: Session, user_id: UUID, data: LiveProgressIn) -> None:
    workout = _active_workout(db, user_id)
    if workout is None:
        raise AppError(409, "NO_ACTIVE_WORKOUT", "No tienes un entrenamiento activo")

    workout.live_exercise_name = data.current_exercise
    workout.live_completed_sets = min(data.completed_sets, data.total_sets) if data.total_sets else 0
    workout.live_total_sets = data.total_sets
    workout.live_resting_until = data.resting_until
    workout.live_snapshot = [exercise.model_dump() for exercise in data.exercises]
    workout.live_updated_at = datetime.now(UTC)
    db.flush()


def get_session_status(db: Session, user_id: UUID) -> SharedSessionStatusOut:
    workout = _active_workout(db, user_id)
    if workout is None or workout.shared_session_id is None:
        return SharedSessionStatusOut(session=None)

    session = db.get(SharedSession, workout.shared_session_id)
    if session is None or (session.ended_at is not None and session.ended_by_id == user_id):
        return SharedSessionStatusOut(session=None)

    partner_id = _partner_id(session, user_id)
    partner = db.get(User, partner_id) if partner_id is not None else None
    partner_workout = (
        db.scalar(
            select(Workout).where(
                Workout.user_id == partner_id,
                Workout.shared_session_id == session.id,
            )
        )
        if partner_id is not None
        else None
    )

    status: Literal["training", "finished", "left"]
    if session.ended_at is not None or partner_workout is None:
        status = "left"
    elif partner_workout.status == WorkoutStatus.finished:
        status = "finished"
    else:
        status = "training"

    progress = None
    if partner_workout is not None and status == "training":
        progress = PartnerProgressOut(
            workout_started_at=partner_workout.started_at,
            exercises=[LiveExerciseIn.model_validate(item) for item in partner_workout.live_snapshot or []],
            current_exercise=partner_workout.live_exercise_name,
            completed_sets=partner_workout.live_completed_sets,
            total_sets=partner_workout.live_total_sets,
            resting_until=partner_workout.live_resting_until,
            updated_at=partner_workout.live_updated_at,
        )

    return SharedSessionStatusOut(
        session=SharedSessionOut(
            id=session.id,
            partner=RequestUserOut(
                user_id=partner_id if partner_id is not None else session.id,
                username=partner.username if partner is not None else "Usuario eliminado",
                avatar_url=avatar_url_for(partner.id, partner.avatar_updated_at) if partner is not None else None,
            ),
            started_at=session.created_at,
            partner_status=status,
            partner_progress=progress,
        )
    )


def leave_session(db: Session, user_id: UUID) -> None:
    workout = _active_workout(db, user_id)
    if workout is None or workout.shared_session_id is None:
        raise AppError(404, "NO_SHARED_SESSION", "No estás entrenando con nadie")

    session = db.get(SharedSession, workout.shared_session_id, with_for_update=True)
    if session is None:
        raise AppError(404, "NO_SHARED_SESSION", "No estás entrenando con nadie")

    if session.ended_at is None:
        session.ended_at = datetime.now(UTC)
        session.ended_by_id = user_id
    db.flush()
