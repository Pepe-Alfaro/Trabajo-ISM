from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models.friendship import Friendship, FriendshipStatus
from app.db.models.muscle_group import MuscleGroup
from app.db.models.presence import Presence
from app.db.models.shared_session import SharedSession
from app.db.models.user import User
from app.db.models.workout import Workout, WorkoutStatus
from app.models.auth import avatar_url_for
from app.models.friends import (
    FriendOut,
    FriendRelation,
    FriendRequestOut,
    FriendRequestResultOut,
    FriendRequestsOut,
    UserCardOut,
    UserSearchOut,
)
from app.models.workouts import MuscleGroupOut
from app.utils.social_service import PRESENCE_TTL

SEARCH_LIMIT = 20


def user_card(user: User) -> UserCardOut:
    return UserCardOut(
        user_id=user.id,
        username=user.username,
        display_name=user.display_name,
        avatar_url=avatar_url_for(user.id, user.avatar_updated_at),
    )


def _pair_filter(a: UUID, b: UUID):
    return or_(
        and_(Friendship.requester_id == a, Friendship.addressee_id == b),
        and_(Friendship.requester_id == b, Friendship.addressee_id == a),
    )


def _get_pair(db: Session, a: UUID, b: UUID) -> Friendship | None:
    return db.scalar(select(Friendship).where(_pair_filter(a, b)).with_for_update())


def _other(friendship: Friendship, user_id: UUID) -> UUID:
    return friendship.addressee_id if friendship.requester_id == user_id else friendship.requester_id


def relation_for(friendship: Friendship | None, user_id: UUID) -> FriendRelation:
    if friendship is None:
        return "none"
    if friendship.status == FriendshipStatus.accepted:
        return "friend"
    return "sent" if friendship.requester_id == user_id else "received"


def friend_ids(db: Session, user_id: UUID) -> list[UUID]:
    rows = db.scalars(
        select(Friendship).where(
            Friendship.status == FriendshipStatus.accepted,
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
    ).all()
    return [_other(row, user_id) for row in rows]


def relations_with(db: Session, user_id: UUID, other_ids: list[UUID]) -> dict[UUID, Friendship]:
    if not other_ids:
        return {}
    rows = db.scalars(
        select(Friendship).where(
            or_(
                and_(Friendship.requester_id == user_id, Friendship.addressee_id.in_(other_ids)),
                and_(Friendship.addressee_id == user_id, Friendship.requester_id.in_(other_ids)),
            )
        )
    ).all()
    return {_other(row, user_id): row for row in rows}


def session_history(db: Session, user_id: UUID) -> dict[UUID, tuple[int, datetime]]:
    partner_col = func.coalesce(
        func.nullif(SharedSession.user_a_id, user_id), SharedSession.user_b_id
    ).label("partner_id")
    rows = db.execute(
        select(partner_col, func.count(SharedSession.id), func.max(SharedSession.created_at))
        .where(or_(SharedSession.user_a_id == user_id, SharedSession.user_b_id == user_id))
        .group_by(partner_col)
    ).all()
    return {row[0]: (row[1], row[2]) for row in rows if row[0] is not None and row[0] != user_id}


def list_friends(db: Session, user_id: UUID) -> list[FriendOut]:
    rows = db.scalars(
        select(Friendship).where(
            Friendship.status == FriendshipStatus.accepted,
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
    ).all()
    if not rows:
        return []
    since = {_other(row, user_id): row.responded_at or row.created_at for row in rows}
    ids = list(since)
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids)))}
    training = set(
        db.scalars(
            select(Workout.user_id).where(Workout.user_id.in_(ids), Workout.status == WorkoutStatus.active)
        )
    )
    cutoff = datetime.now(UTC) - PRESENCE_TTL
    presences = {
        p.user_id: (p, mg)
        for p, mg in db.execute(
            select(Presence, MuscleGroup)
            .outerjoin(MuscleGroup, MuscleGroup.id == Presence.muscle_group_id)
            .where(Presence.user_id.in_(ids), Presence.updated_at >= cutoff)
        ).all()
    }
    history = session_history(db, user_id)

    result: list[FriendOut] = []
    for uid in ids:
        user = users.get(uid)
        if user is None:
            continue
        presence = presences.get(uid)
        activity = "training" if uid in training else "visible" if presence else "offline"
        mg = presence[1] if presence and uid in training else None
        count, last = history.get(uid, (0, None))
        result.append(
            FriendOut(
                **user_card(user).model_dump(),
                activity=activity,
                muscle_group=MuscleGroupOut.model_validate(mg) if mg is not None else None,
                sessions_together=count,
                last_trained_at=last,
                friends_since=since[uid],
            )
        )
    order = {"training": 0, "visible": 1, "offline": 2}
    result.sort(key=lambda f: (order[f.activity], -(f.last_trained_at.timestamp() if f.last_trained_at else 0), f.username))
    return result


def list_requests(db: Session, user_id: UUID) -> FriendRequestsOut:
    rows = db.execute(
        select(Friendship, User)
        .join(
            User,
            User.id
            == func.coalesce(func.nullif(Friendship.requester_id, user_id), Friendship.addressee_id),
        )
        .where(
            Friendship.status == FriendshipStatus.pending,
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
        .order_by(Friendship.created_at.desc())
    ).all()
    received: list[FriendRequestOut] = []
    sent: list[FriendRequestOut] = []
    for friendship, other in rows:
        item = FriendRequestOut(id=friendship.id, user=user_card(other), created_at=friendship.created_at)
        (sent if friendship.requester_id == user_id else received).append(item)
    return FriendRequestsOut(received=received, sent=sent)


def send_request(db: Session, user_id: UUID, other_id: UUID) -> FriendRequestResultOut:
    if other_id == user_id:
        raise AppError(422, "SELF_FRIEND", "No puedes añadirte a ti mismo")
    if db.get(User, other_id) is None:
        raise AppError(404, "USER_NOT_FOUND", "Usuario no encontrado")

    existing = _get_pair(db, user_id, other_id)
    if existing is not None:
        if existing.status == FriendshipStatus.pending and existing.addressee_id == user_id:
            existing.status = FriendshipStatus.accepted
            existing.responded_at = datetime.now(UTC)
            db.flush()
        return FriendRequestResultOut(relation=relation_for(existing, user_id), request_id=existing.id)

    friendship = Friendship(requester_id=user_id, addressee_id=other_id)
    try:
        with db.begin_nested():
            db.add(friendship)
            db.flush()
    except IntegrityError as exc:
        raise AppError(409, "FRIEND_REQUEST_EXISTS", "Ya hay una solicitud entre vosotros") from exc
    return FriendRequestResultOut(relation="sent", request_id=friendship.id)


def _get_request(db: Session, request_id: UUID) -> Friendship:
    friendship = db.scalar(select(Friendship).where(Friendship.id == request_id).with_for_update())
    if friendship is None or friendship.status != FriendshipStatus.pending:
        raise AppError(404, "FRIEND_REQUEST_NOT_FOUND", "Solicitud no encontrada")
    return friendship


def accept_request(db: Session, user_id: UUID, request_id: UUID) -> FriendRequestResultOut:
    friendship = _get_request(db, request_id)
    if friendship.addressee_id != user_id:
        raise AppError(404, "FRIEND_REQUEST_NOT_FOUND", "Solicitud no encontrada")
    friendship.status = FriendshipStatus.accepted
    friendship.responded_at = datetime.now(UTC)
    db.flush()
    return FriendRequestResultOut(relation="friend", request_id=friendship.id)


def delete_request(db: Session, user_id: UUID, request_id: UUID) -> None:
    friendship = _get_request(db, request_id)
    if user_id not in (friendship.requester_id, friendship.addressee_id):
        raise AppError(404, "FRIEND_REQUEST_NOT_FOUND", "Solicitud no encontrada")
    db.delete(friendship)
    db.flush()


def remove_friend(db: Session, user_id: UUID, other_id: UUID) -> None:
    friendship = _get_pair(db, user_id, other_id)
    if friendship is None or friendship.status != FriendshipStatus.accepted:
        raise AppError(404, "FRIEND_NOT_FOUND", "No sois amigos")
    db.delete(friendship)
    db.flush()


def search_users(db: Session, user_id: UUID, query: str) -> list[UserSearchOut]:
    term = query.strip().lstrip("@").lower()
    if not term:
        return []
    users = list(
        db.scalars(
            select(User)
            .where(
                User.id != user_id,
                or_(
                    func.lower(User.username).startswith(term, autoescape=True),
                    func.lower(User.display_name).contains(term, autoescape=True),
                ),
            )
            .order_by(func.length(User.username), User.username)
            .limit(SEARCH_LIMIT)
        )
    )
    relations = relations_with(db, user_id, [u.id for u in users])
    return [
        UserSearchOut(
            **user_card(user).model_dump(),
            relation=relation_for(relations.get(user.id), user_id),
            request_id=relations[user.id].id if user.id in relations else None,
        )
        for user in users
    ]
