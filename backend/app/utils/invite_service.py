from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.shared_session import SharedSession
from app.db.models.training_request import RequestStatus
from app.db.models.user import User
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_invite import WorkoutInvite
from app.models.routines import RoutineForWorkout
from app.models.social import (
    PartnerCandidateOut,
    RequestUserOut,
    WorkoutInviteAcceptIn,
    WorkoutInviteAcceptOut,
    WorkoutInviteCreateIn,
    WorkoutInviteOut,
)
from app.models.auth import avatar_url_for
from app.utils import friends_service, social_service, workouts_service
from app.utils.routines import get_routine_for_workout

INVITE_TTL = timedelta(minutes=30)
PARTNER_LIMIT = 10


def _now() -> datetime:
    return datetime.now(UTC)


def _active_workout(db: Session, user_id: UUID, lock: bool = False) -> Workout | None:
    stmt = select(Workout).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    if lock:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def _in_live_session(db: Session, workout: Workout) -> bool:
    if workout.shared_session_id is None:
        return False
    session = db.get(SharedSession, workout.shared_session_id)
    if session is None or session.ended_at is not None:
        return False
    partner_active = db.scalar(
        select(Workout.id).where(
            Workout.shared_session_id == session.id,
            Workout.user_id != workout.user_id,
            Workout.status == WorkoutStatus.active,
        )
    )
    return partner_active is not None


def _routine_for(db: Session, invite: WorkoutInvite) -> RoutineForWorkout | None:
    if invite.routine_id is None:
        return None
    try:
        return get_routine_for_workout(db, invite.sender_id, invite.routine_id)
    except AppError:
        return None


def _build_out(db: Session, invite: WorkoutInvite, users: dict[UUID, User]) -> WorkoutInviteOut:
    routine = _routine_for(db, invite)
    muscle_groups: list[str] = []
    if routine is not None:
        for item in routine.exercises:
            if item.muscle_group.name not in muscle_groups:
                muscle_groups.append(item.muscle_group.name)
    return WorkoutInviteOut(
        id=invite.id,
        from_user=_user_ref(users, invite.sender_id),
        to_user=_user_ref(users, invite.receiver_id),
        routine_name=invite.routine_name,
        exercise_count=len(routine.exercises) if routine is not None else 0,
        muscle_groups=muscle_groups,
        status=invite.status,
        created_at=invite.created_at,
    )


def _usernames(db: Session, ids: list[UUID]) -> dict[UUID, User]:
    if not ids:
        return {}
    return {user.id: user for user in db.scalars(select(User).where(User.id.in_(ids)))}


def _user_ref(users: dict[UUID, User], user_id: UUID) -> RequestUserOut:
    user = users.get(user_id)
    if user is None:
        return RequestUserOut(user_id=user_id, username="Usuario eliminado")
    return RequestUserOut(
        user_id=user.id,
        username=user.username,
        avatar_url=avatar_url_for(user.id, user.avatar_updated_at),
    )


def _expire_stale(db: Session, now: datetime) -> None:
    stale = db.scalars(
        select(WorkoutInvite)
        .join(Workout, Workout.id == WorkoutInvite.sender_workout_id)
        .where(
            WorkoutInvite.status == RequestStatus.pending,
            or_(
                WorkoutInvite.created_at < now - INVITE_TTL,
                Workout.status != WorkoutStatus.active,
            ),
        )
    ).all()
    for invite in stale:
        invite.status = RequestStatus.cancelled
        invite.responded_at = now
    if stale:
        db.flush()


def create_invite(db: Session, user_id: UUID, data: WorkoutInviteCreateIn) -> WorkoutInviteOut:
    if data.receiver_id == user_id:
        raise AppError(422, "CANNOT_INVITE_SELF", "No puedes invitarte a ti mismo", field="receiver_id")

    workout = _active_workout(db, user_id, lock=True)
    if workout is None:
        raise AppError(409, "NO_ACTIVE_WORKOUT", "Empieza un entrenamiento antes de invitar a alguien")
    if _in_live_session(db, workout):
        raise AppError(409, "ALREADY_SHARED", "Ya estás entrenando con alguien")

    receiver = db.get(User, data.receiver_id)
    if receiver is None:
        raise AppError(404, "USER_NOT_FOUND", "Usuario no encontrado")
    if not receiver.accepts_requests:
        raise AppError(409, "REQUESTS_DISABLED", "Este usuario no acepta invitaciones")

    now = _now()
    for previous in db.scalars(
        select(WorkoutInvite).where(
            WorkoutInvite.sender_id == user_id, WorkoutInvite.status == RequestStatus.pending
        )
    ):
        previous.status = RequestStatus.cancelled
        previous.responded_at = now
    db.flush()

    invite = WorkoutInvite(
        sender_id=user_id,
        receiver_id=receiver.id,
        sender_workout_id=workout.id,
        routine_id=workout.routine_id,
        routine_name=workout.routine_name,
        status=RequestStatus.pending,
        created_at=now,
    )
    try:
        with db.begin_nested():
            db.add(invite)
            db.flush()
    except IntegrityError as exc:
        raise AppError(409, "INVITE_ALREADY_PENDING", "Ya tienes una invitación pendiente") from exc

    return _build_out(db, invite, _usernames(db, [user_id, receiver.id]))


def list_invites(
    db: Session, user_id: UUID, box: Literal["received", "sent"]
) -> list[WorkoutInviteOut]:
    now = _now()
    _expire_stale(db, now)
    owner = WorkoutInvite.receiver_id == user_id if box == "received" else WorkoutInvite.sender_id == user_id
    window = WorkoutInvite.created_at >= now - INVITE_TTL
    if box == "received":
        conditions = [owner, window, WorkoutInvite.status == RequestStatus.pending]
    else:
        conditions = [owner, or_(window, WorkoutInvite.responded_at >= now - INVITE_TTL)]
    invites = list(
        db.scalars(select(WorkoutInvite).where(*conditions).order_by(WorkoutInvite.created_at.desc()))
    )
    users = _usernames(db, [uid for inv in invites for uid in (inv.sender_id, inv.receiver_id)])
    return [_build_out(db, invite, users) for invite in invites]


def _get_pending(db: Session, invite_id: UUID, **owner: UUID) -> WorkoutInvite:
    stmt = select(WorkoutInvite).where(WorkoutInvite.id == invite_id).with_for_update()
    for column, value in owner.items():
        stmt = stmt.where(getattr(WorkoutInvite, column) == value)
    invite = db.scalar(stmt)
    if invite is None:
        raise AppError(404, "INVITE_NOT_FOUND", "Invitación no encontrada")
    if invite.status != RequestStatus.pending or invite.created_at < _now() - INVITE_TTL:
        raise AppError(409, "INVITE_NOT_PENDING", "La invitación ya no está disponible")
    return invite


def accept_invite(
    db: Session, user_id: UUID, invite_id: UUID, data: WorkoutInviteAcceptIn
) -> WorkoutInviteAcceptOut:
    invite = _get_pending(db, invite_id, receiver_id=user_id)

    sender_workout = db.scalar(
        select(Workout)
        .where(Workout.id == invite.sender_workout_id, Workout.status == WorkoutStatus.active)
        .with_for_update()
    )
    if sender_workout is None or _in_live_session(db, sender_workout):
        invite.status = RequestStatus.cancelled
        invite.responded_at = _now()
        db.flush()
        raise AppError(409, "INVITE_NOT_PENDING", "Tu amigo ya no está esperando")

    current = _active_workout(db, user_id, lock=True)
    if current is not None:
        if not data.discard_active:
            raise AppError(
                409,
                "ACTIVE_WORKOUT_EXISTS",
                "Ya tienes un entrenamiento en curso",
            )
        workouts_service.discard_workout(db, user_id, current.id)

    now = _now()
    workout = Workout(
        user_id=user_id,
        routine_id=None,
        routine_name=invite.routine_name,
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
        raise AppError(409, "ACTIVE_WORKOUT_EXISTS", "Ya tienes un entrenamiento en curso") from exc
    social_service.attach_workout(db, user_id, workout.id)

    session = SharedSession(request_id=None, user_a_id=invite.sender_id, user_b_id=user_id)
    db.add(session)
    db.flush()
    workout.shared_session_id = session.id
    sender_workout.shared_session_id = session.id

    invite.status = RequestStatus.accepted
    invite.responded_at = now
    db.flush()

    start_out = workouts_service.build_start_out(db, user_id, workout, _routine_for(db, invite))
    sender = db.get(User, invite.sender_id)
    return WorkoutInviteAcceptOut(
        workout=start_out,
        shared_session_id=session.id,
        partner=RequestUserOut(
            user_id=invite.sender_id,
            username=sender.username if sender is not None else "Usuario eliminado",
            avatar_url=avatar_url_for(sender.id, sender.avatar_updated_at) if sender is not None else None,
        ),
    )


def reject_invite(db: Session, user_id: UUID, invite_id: UUID) -> None:
    invite = _get_pending(db, invite_id, receiver_id=user_id)
    invite.status = RequestStatus.rejected
    invite.responded_at = _now()
    db.flush()


def cancel_invite(db: Session, user_id: UUID, invite_id: UUID) -> None:
    invite = _get_pending(db, invite_id, sender_id=user_id)
    invite.status = RequestStatus.cancelled
    invite.responded_at = _now()
    db.flush()


def list_partner_candidates(db: Session, user_id: UUID, query: str | None) -> list[PartnerCandidateOut]:
    history = friends_service.session_history(db, user_id)
    friends = set(friends_service.friend_ids(db, user_id))

    term = (query or "").strip().lstrip("@").lower()
    if term:
        users = list(
            db.scalars(
                select(User)
                .where(
                    User.id != user_id,
                    User.accepts_requests.is_(True),
                    func.lower(User.username).startswith(term, autoescape=True),
                )
                .order_by(func.length(User.username), User.username)
                .limit(PARTNER_LIMIT)
            )
        )
        users.sort(key=lambda u: u.id not in friends)
    else:
        ids = list(friends | set(history))
        users = [u for u in db.scalars(select(User).where(User.id.in_(ids))) if u.accepts_requests] if ids else []
        users.sort(
            key=lambda u: (
                u.id not in friends,
                -(history[u.id][1].timestamp() if u.id in history else 0),
                u.username,
            )
        )
        users = users[:PARTNER_LIMIT]

    return [
        PartnerCandidateOut(
            user_id=user.id,
            username=user.username,
            display_name=user.display_name,
            avatar_url=avatar_url_for(user.id, user.avatar_updated_at),
            is_friend=user.id in friends,
            sessions_together=history.get(user.id, (0, None))[0],
            last_trained_at=history.get(user.id, (0, None))[1],
        )
        for user in users
    ]
