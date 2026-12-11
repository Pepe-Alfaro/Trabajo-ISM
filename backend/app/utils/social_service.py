from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import and_, delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.muscle_group import MuscleGroup
from app.db.models.presence import Presence
from app.db.models.shared_session import SharedSession
from app.db.models.training_request import RequestStatus, TrainingRequest
from app.db.models.user import User
from app.db.models.workout import Workout, WorkoutStatus
from app.models.social import (
    NearbyUserOut,
    RequestUserOut,
    TrainingRequestAcceptOut,
    TrainingRequestActionOut,
    TrainingRequestCreateIn,
    TrainingRequestOut,
    VisibilityActiveOut,
    VisibilityIn,
    VisibilityInactiveOut,
    VisibilityOut,
)
from app.models.auth import avatar_url_for
from app.models.workouts import MuscleGroupOut
from app.utils.geo import bounding_box, distance_label, haversine_m

PRESENCE_TTL = timedelta(minutes=3)
NEARBY_RADIUS_M = 500.0
REQUEST_HISTORY_WINDOW = timedelta(hours=24)


def _presence_cutoff(now: datetime | None = None) -> datetime:
    current = now or datetime.now(UTC)
    return current - PRESENCE_TTL


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _cancel_pending_requests_for_users(
    db: Session, user_ids: list[UUID], now: datetime, exclude_request_id: UUID | None = None
) -> None:
    if not user_ids:
        return

    conditions = [
        TrainingRequest.status == RequestStatus.pending,
        or_(
            TrainingRequest.sender_id.in_(user_ids),
            TrainingRequest.receiver_id.in_(user_ids),
        ),
    ]
    if exclude_request_id is not None:
        conditions.append(TrainingRequest.id != exclude_request_id)

    db.execute(
        update(TrainingRequest)
        .where(*conditions)
        .values(status=RequestStatus.cancelled, responded_at=now)
    )


def _get_active_presence(
    db: Session, user_id: UUID, now: datetime | None = None
) -> Presence | None:
    cutoff = _presence_cutoff(now)
    return db.scalar(
        select(Presence).where(
            Presence.user_id == user_id,
            Presence.updated_at >= cutoff,
        )
    )


def _validate_muscle_group(db: Session, muscle_group_id: int | None) -> MuscleGroupOut | None:
    if muscle_group_id is None:
        return None
    mg = db.get(MuscleGroup, muscle_group_id)
    if mg is None:
        raise AppError(
            422,
            "MUSCLE_GROUP_NOT_FOUND",
            "Grupo muscular no encontrado",
            field="muscle_group_id",
        )
    return MuscleGroupOut.model_validate(mg)


def _get_usernames(db: Session, user_ids: list[UUID]) -> dict[UUID, str]:
    unique_ids = list(dict.fromkeys(user_ids))
    if not unique_ids:
        return {}

    rows = db.execute(select(User.id, User.username).where(User.id.in_(unique_ids))).all()
    return {uid: username for uid, username in rows}


def _load_active_presences_with_mg(
    db: Session, user_ids: list[UUID], now: datetime
) -> dict[UUID, tuple[Presence, str | None]]:
    unique_ids = list(dict.fromkeys(user_ids))
    if not unique_ids:
        return {}

    cutoff = _presence_cutoff(now)
    rows = db.execute(
        select(Presence, MuscleGroup.name)
        .outerjoin(MuscleGroup, MuscleGroup.id == Presence.muscle_group_id)
        .where(
            Presence.user_id.in_(unique_ids),
            Presence.updated_at >= cutoff,
        )
    ).all()
    return {presence.user_id: (presence, mg_name) for presence, mg_name in rows}


def _build_request_out(
    req: TrainingRequest,
    usernames: dict[UUID, str],
    active_presences: dict[UUID, tuple[Presence, str | None]],
) -> TrainingRequestOut:
    from_info = active_presences.get(req.sender_id)
    to_info = active_presences.get(req.receiver_id)

    from_muscle_group = from_info[1] if from_info is not None else None
    dist_str: str | None = None
    if from_info is not None and to_info is not None:
        dist_m = haversine_m(
            from_info[0].lat,
            from_info[0].lon,
            to_info[0].lat,
            to_info[0].lon,
        )
        dist_str = distance_label(dist_m)

    return TrainingRequestOut(
        id=req.id,
        from_user=RequestUserOut(
            user_id=req.sender_id,
            username=usernames.get(req.sender_id, "Usuario eliminado"),
        ),
        to_user=RequestUserOut(
            user_id=req.receiver_id,
            username=usernames.get(req.receiver_id, "Usuario eliminado"),
        ),
        message=req.message,
        status=req.status,
        created_at=req.created_at,
        from_muscle_group=from_muscle_group,
        distance_label=dist_str,
    )


def deactivate_visibility(db: Session, user_id: UUID) -> None:
    """Desactiva la visibilidad del usuario y cancela sus solicitudes pendientes.

    Contrato público usado por workouts (finish, discard) y auth (logout). Es idempotente.
    """
    now = datetime.now(UTC)
    db.execute(delete(Presence).where(Presence.user_id == user_id))
    _cancel_pending_requests_for_users(db, [user_id], now)
    db.flush()


def detach_workout(db: Session, user_id: UUID) -> None:
    now = datetime.now(UTC)
    presence = db.get(Presence, user_id)
    if presence is not None:
        presence.workout_id = None
    _cancel_pending_requests_for_users(db, [user_id], now)
    db.flush()


def attach_workout(db: Session, user_id: UUID, workout_id: UUID) -> None:
    presence = db.get(Presence, user_id)
    if presence is not None:
        presence.workout_id = workout_id
        db.flush()


def _active_workout_id(db: Session, user_id: UUID) -> UUID | None:
    return db.scalar(
        select(Workout.id).where(Workout.user_id == user_id, Workout.status == WorkoutStatus.active)
    )


def on_user_deleted(db: Session, user_id: UUID) -> None:
    """Limpia la presencia y cancela solicitudes pendientes antes de borrar una cuenta."""
    deactivate_visibility(db, user_id)


def cleanup_expired_presences(db: Session, max_age_minutes: int = 3) -> int:
    """Delete expired presences and cancel their pending training requests."""
    now = datetime.now(UTC)
    cutoff = now - timedelta(minutes=max_age_minutes)
    expired_user_ids = list(
        db.scalars(select(Presence.user_id).where(Presence.updated_at < cutoff)).all()
    )
    if not expired_user_ids:
        return 0

    _cancel_pending_requests_for_users(db, expired_user_ids, now)
    result = db.execute(delete(Presence).where(Presence.user_id.in_(expired_user_ids)))
    db.flush()
    return int(result.rowcount or 0)


def get_visibility(db: Session, user_id: UUID) -> VisibilityOut:
    """Return the current user's visibility status (CU-20, CU-21)."""
    now = datetime.now(UTC)
    presence = _get_active_presence(db, user_id, now)
    if presence is None:
        return VisibilityInactiveOut(visible=False)

    mg_out: MuscleGroupOut | None = None
    if presence.muscle_group_id is not None:
        mg = db.get(MuscleGroup, presence.muscle_group_id)
        if mg is not None:
            mg_out = MuscleGroupOut.model_validate(mg)

    return VisibilityActiveOut(
        visible=True,
        muscle_group=mg_out,
        updated_at=presence.updated_at,
    )


def activate_visibility(db: Session, user_id: UUID, data: VisibilityIn) -> VisibilityActiveOut:
    active_workout_id = _active_workout_id(db, user_id)
    mg_out = _validate_muscle_group(db, data.muscle_group_id)
    now = datetime.now(UTC)
    cutoff = _presence_cutoff(now)

    presence = db.get(Presence, user_id)
    if presence is not None:
        if _ensure_utc(presence.updated_at) < cutoff:
            _cancel_pending_requests_for_users(db, [user_id], now)
        presence.workout_id = active_workout_id
        presence.lat = data.lat
        presence.lon = data.lon
        presence.muscle_group_id = data.muscle_group_id
        presence.updated_at = now
    else:
        presence = Presence(
            user_id=user_id,
            workout_id=active_workout_id,
            lat=data.lat,
            lon=data.lon,
            muscle_group_id=data.muscle_group_id,
            updated_at=now,
        )
        db.add(presence)

    db.flush()
    return VisibilityActiveOut(
        visible=True,
        muscle_group=mg_out,
        updated_at=presence.updated_at,
    )


def update_visibility(db: Session, user_id: UUID, data: VisibilityIn) -> VisibilityActiveOut:
    """Update location, muscle group, and heartbeat timestamp for an already-visible user (CU-20)."""
    mg_out = _validate_muscle_group(db, data.muscle_group_id)
    now = datetime.now(UTC)
    presence = _get_active_presence(db, user_id, now)
    if presence is None:
        raise AppError(404, "NOT_VISIBLE", "No tienes la visibilidad activada")

    presence.workout_id = _active_workout_id(db, user_id)
    presence.lat = data.lat
    presence.lon = data.lon
    presence.muscle_group_id = data.muscle_group_id
    presence.updated_at = now
    db.flush()

    return VisibilityActiveOut(
        visible=True,
        muscle_group=mg_out,
        updated_at=presence.updated_at,
    )


def get_nearby_users(
    db: Session, user_id: UUID, lat: float, lon: float
) -> list[NearbyUserOut]:
    """List visible users within 500 m, sorted closest-first, without exact coordinates (CU-22)."""
    now = datetime.now(UTC)
    my_presence = _get_active_presence(db, user_id, now)
    if my_presence is None:
        raise AppError(
            403,
            "MUST_BE_VISIBLE",
            "Debes activar tu visibilidad para consultar usuarios cercanos",
        )

    my_presence.lat = lat
    my_presence.lon = lon
    my_presence.updated_at = now
    db.flush()

    min_lat, max_lat, min_lon, max_lon = bounding_box(lat, lon, NEARBY_RADIUS_M)
    cutoff = _presence_cutoff(now)

    rows = db.execute(
        select(Presence, User, MuscleGroup)
        .join(User, User.id == Presence.user_id)
        .outerjoin(MuscleGroup, MuscleGroup.id == Presence.muscle_group_id)
        .where(
            Presence.user_id != user_id,
            Presence.updated_at >= cutoff,
            Presence.lat >= min_lat,
            Presence.lat <= max_lat,
            Presence.lon >= min_lon,
            Presence.lon <= max_lon,
        )
    ).all()

    candidates: list[tuple[float, User, MuscleGroup | None]] = []
    training_ids: set[UUID] = set()
    for presence, other_user, mg in rows:
        dist_m = haversine_m(lat, lon, presence.lat, presence.lon)
        if dist_m <= NEARBY_RADIUS_M:
            candidates.append((dist_m, other_user, mg))
            if presence.workout_id is not None:
                training_ids.add(other_user.id)

    if not candidates:
        return []

    candidates.sort(key=lambda item: item[0])
    other_ids = [other_user.id for _, other_user, _ in candidates]

    pending_reqs = db.scalars(
        select(TrainingRequest).where(
            TrainingRequest.status == RequestStatus.pending,
            or_(
                and_(
                    TrainingRequest.sender_id == user_id,
                    TrainingRequest.receiver_id.in_(other_ids),
                ),
                and_(
                    TrainingRequest.receiver_id == user_id,
                    TrainingRequest.sender_id.in_(other_ids),
                ),
            ),
        )
    ).all()

    request_status_map: dict[UUID, Literal["sent", "received"]] = {}
    for req in pending_reqs:
        if req.sender_id == user_id:
            request_status_map[req.receiver_id] = "sent"
        else:
            request_status_map[req.sender_id] = "received"

    from app.utils import friends_service

    friendships = friends_service.relations_with(db, user_id, other_ids)

    return [
        NearbyUserOut(
            user_id=other_user.id,
            username=other_user.username,
            display_name=other_user.display_name,
            avatar_url=avatar_url_for(other_user.id, other_user.avatar_updated_at),
            training=other_user.id in training_ids,
            friend_relation=friends_service.relation_for(friendships.get(other_user.id), user_id),
            distance_label=distance_label(dist_m),
            muscle_group=MuscleGroupOut.model_validate(mg) if mg is not None else None,
            accepts_requests=other_user.accepts_requests,
            request_status=request_status_map.get(other_user.id),
        )
        for dist_m, other_user, mg in candidates
    ]


def create_training_request(
    db: Session, user_id: UUID, data: TrainingRequestCreateIn
) -> TrainingRequestOut:
    """Send a joint training request to a visible nearby user (CU-23)."""
    if data.receiver_id == user_id:
        raise AppError(
            422,
            "CANNOT_REQUEST_SELF",
            "No puedes enviarte una solicitud a ti mismo",
            field="receiver_id",
        )

    now = datetime.now(UTC)
    sender_presence = _get_active_presence(db, user_id, now)
    if sender_presence is None:
        raise AppError(
            403,
            "MUST_BE_VISIBLE",
            "Debes activar tu visibilidad para enviar solicitudes",
        )

    receiver = db.get(User, data.receiver_id)
    if receiver is None:
        raise AppError(404, "USER_NOT_FOUND", "Usuario no encontrado")

    receiver_presence = _get_active_presence(db, data.receiver_id, now)
    if receiver_presence is None:
        raise AppError(409, "RECEIVER_NOT_AVAILABLE", "El usuario ya no está disponible")

    dist_m = haversine_m(
        sender_presence.lat,
        sender_presence.lon,
        receiver_presence.lat,
        receiver_presence.lon,
    )
    if dist_m > NEARBY_RADIUS_M:
        raise AppError(409, "RECEIVER_NOT_AVAILABLE", "El usuario ya no está disponible")

    if not receiver.accepts_requests:
        raise AppError(409, "REQUESTS_DISABLED", "El usuario no acepta solicitudes")

    existing_pending = db.scalar(
        select(TrainingRequest.id).where(
            TrainingRequest.status == RequestStatus.pending,
            or_(
                and_(
                    TrainingRequest.sender_id == user_id,
                    TrainingRequest.receiver_id == data.receiver_id,
                ),
                and_(
                    TrainingRequest.sender_id == data.receiver_id,
                    TrainingRequest.receiver_id == user_id,
                ),
            ),
        )
    )
    if existing_pending is not None:
        raise AppError(
            409,
            "REQUEST_ALREADY_PENDING",
            "Ya hay una solicitud pendiente entre ambos",
        )

    req = TrainingRequest(
        sender_id=user_id,
        receiver_id=data.receiver_id,
        message=data.message,
        status=RequestStatus.pending,
    )
    try:
        with db.begin_nested():
            db.add(req)
            db.flush()
    except IntegrityError as exc:
        constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
        if constraint == "uq_training_requests_pending_pair":
            raise AppError(
                409,
                "REQUEST_ALREADY_PENDING",
                "Ya hay una solicitud pendiente entre ambos",
            ) from exc
        raise

    usernames = _get_usernames(db, [user_id, data.receiver_id])
    active_presences = _load_active_presences_with_mg(db, [user_id, data.receiver_id], now)
    return _build_request_out(req, usernames, active_presences)


def list_training_requests(
    db: Session,
    user_id: UUID,
    box: Literal["received", "sent"],
    status: RequestStatus | None = None,
) -> list[TrainingRequestOut]:
    """List received or sent training requests (filtered by status or last 24h)."""
    now = datetime.now(UTC)
    owner_filter = (
        TrainingRequest.receiver_id == user_id
        if box == "received"
        else TrainingRequest.sender_id == user_id
    )
    conditions = [owner_filter]
    if status is not None:
        conditions.append(TrainingRequest.status == status)
    else:
        conditions.append(TrainingRequest.created_at >= now - REQUEST_HISTORY_WINDOW)

    requests = list(
        db.scalars(
            select(TrainingRequest)
            .where(*conditions)
            .order_by(TrainingRequest.created_at.desc())
        ).all()
    )
    if not requests:
        return []

    user_ids = [uid for req in requests for uid in (req.sender_id, req.receiver_id)]
    usernames = _get_usernames(db, user_ids)
    active_presences = _load_active_presences_with_mg(db, user_ids, now)

    return [_build_request_out(req, usernames, active_presences) for req in requests]


def accept_training_request(
    db: Session, user_id: UUID, request_id: UUID
) -> TrainingRequestAcceptOut:
    """Accept a pending request, create a SharedSession, link both workouts, and cancel others (CU-24)."""
    req = db.scalar(
        select(TrainingRequest)
        .where(
            TrainingRequest.id == request_id,
            TrainingRequest.receiver_id == user_id,
        )
        .with_for_update()
    )
    if req is None:
        raise AppError(404, "REQUEST_NOT_FOUND", "Solicitud no encontrada")

    if req.status != RequestStatus.pending:
        raise AppError(409, "REQUEST_NOT_PENDING", "La solicitud ya no está disponible")

    now = datetime.now(UTC)
    sender_presence = _get_active_presence(db, req.sender_id, now)
    receiver_presence = _get_active_presence(db, req.receiver_id, now)
    if sender_presence is None or receiver_presence is None:
        raise AppError(409, "SENDER_NOT_AVAILABLE", "El usuario ya no está disponible")

    dist_m = haversine_m(
        sender_presence.lat,
        sender_presence.lon,
        receiver_presence.lat,
        receiver_presence.lon,
    )
    if dist_m > NEARBY_RADIUS_M:
        raise AppError(409, "SENDER_NOT_AVAILABLE", "El usuario ya no está disponible")

    sender_workout = db.scalar(
        select(Workout)
        .where(
            Workout.user_id == req.sender_id,
            Workout.status == WorkoutStatus.active,
        )
        .with_for_update()
    )
    receiver_workout = db.scalar(
        select(Workout)
        .where(
            Workout.user_id == req.receiver_id,
            Workout.status == WorkoutStatus.active,
        )
        .with_for_update()
    )
    if sender_workout is None or receiver_workout is None:
        raise AppError(409, "SENDER_NOT_AVAILABLE", "El entrenamiento ya no está activo")

    req.status = RequestStatus.accepted
    req.responded_at = now

    shared_session = SharedSession(
        request_id=req.id,
        user_a_id=req.sender_id,
        user_b_id=req.receiver_id,
    )
    db.add(shared_session)
    db.flush()

    sender_workout.shared_session_id = shared_session.id
    receiver_workout.shared_session_id = shared_session.id

    _cancel_pending_requests_for_users(
        db,
        [req.sender_id, req.receiver_id],
        now,
        exclude_request_id=req.id,
    )
    db.flush()

    usernames = _get_usernames(db, [req.sender_id])
    return TrainingRequestAcceptOut(
        request_id=req.id,
        shared_session_id=shared_session.id,
        partner=RequestUserOut(
            user_id=req.sender_id,
            username=usernames.get(req.sender_id, "Usuario eliminado"),
        ),
    )


def reject_training_request(
    db: Session, user_id: UUID, request_id: UUID
) -> TrainingRequestActionOut:
    """Reject a pending received training request (CU-25)."""
    req = db.scalar(
        select(TrainingRequest)
        .where(
            TrainingRequest.id == request_id,
            TrainingRequest.receiver_id == user_id,
        )
        .with_for_update()
    )
    if req is None:
        raise AppError(404, "REQUEST_NOT_FOUND", "Solicitud no encontrada")

    if req.status != RequestStatus.pending:
        raise AppError(409, "REQUEST_NOT_PENDING", "La solicitud ya no está disponible")

    req.status = RequestStatus.rejected
    req.responded_at = datetime.now(UTC)
    db.flush()
    return TrainingRequestActionOut(status="rejected")


def cancel_training_request(
    db: Session, user_id: UUID, request_id: UUID
) -> TrainingRequestActionOut:
    """Cancel a pending sent training request (CU-23 1.a)."""
    req = db.scalar(
        select(TrainingRequest)
        .where(
            TrainingRequest.id == request_id,
            TrainingRequest.sender_id == user_id,
        )
        .with_for_update()
    )
    if req is None:
        raise AppError(404, "REQUEST_NOT_FOUND", "Solicitud no encontrada")

    if req.status != RequestStatus.pending:
        raise AppError(409, "REQUEST_NOT_PENDING", "La solicitud ya no está disponible")

    req.status = RequestStatus.cancelled
    req.responded_at = datetime.now(UTC)
    db.flush()
    return TrainingRequestActionOut(status="cancelled")
