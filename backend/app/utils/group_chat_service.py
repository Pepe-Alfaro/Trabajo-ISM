from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import CommunityGroupMember, CommunityGroupMessage, GroupRole, User
from app.models.groups import GroupMessageIn, GroupMessageOut, GroupMessagesOut
from app.utils.friends_service import user_card
from app.utils.groups_service import get_membership


def _message_out(message: CommunityGroupMessage, user: User) -> GroupMessageOut:
    return GroupMessageOut(
        id=message.id,
        client_id=message.client_id,
        user=user_card(user),
        text=message.text,
        created_at=message.created_at,
    )


def list_messages(
    db: Session, user_id: UUID, group_id: UUID, before: int | None, limit: int
) -> GroupMessagesOut:
    _, membership = get_membership(db, group_id, user_id)
    stmt = (
        select(CommunityGroupMessage, User)
        .join(User, User.id == CommunityGroupMessage.user_id)
        .where(
            CommunityGroupMessage.group_id == group_id,
            CommunityGroupMessage.created_at >= membership.joined_at,
        )
        .order_by(CommunityGroupMessage.id.desc())
        .limit(limit + 1)
    )
    if before is not None:
        stmt = stmt.where(CommunityGroupMessage.id < before)
    rows = db.execute(stmt).all()
    return GroupMessagesOut(
        items=[_message_out(message, user) for message, user in rows[:limit]],
        has_more=len(rows) > limit,
        last_read_id=membership.last_read_id,
    )


def send_message(
    db: Session, user_id: UUID, group_id: UUID, data: GroupMessageIn
) -> GroupMessageOut:
    get_membership(db, group_id, user_id)
    db.execute(
        insert(CommunityGroupMessage)
        .values(group_id=group_id, user_id=user_id, client_id=data.client_id, text=data.text)
        .on_conflict_do_nothing(index_elements=["user_id", "client_id"])
    )
    row = db.execute(
        select(CommunityGroupMessage, User)
        .join(User, User.id == CommunityGroupMessage.user_id)
        .where(
            CommunityGroupMessage.user_id == user_id,
            CommunityGroupMessage.client_id == data.client_id,
            CommunityGroupMessage.group_id == group_id,
        )
    ).one_or_none()
    if row is None:
        raise AppError(409, "MESSAGE_EXISTS", "No se pudo enviar el mensaje")
    return _message_out(*row)


def delete_message(db: Session, user_id: UUID, group_id: UUID, message_id: int) -> None:
    _, membership = get_membership(db, group_id, user_id)
    message = db.scalar(
        select(CommunityGroupMessage).where(
            CommunityGroupMessage.id == message_id, CommunityGroupMessage.group_id == group_id
        )
    )
    if message is None:
        raise AppError(404, "MESSAGE_NOT_FOUND", "El mensaje ya no existe")
    if message.user_id != user_id and membership.role != GroupRole.admin:
        raise AppError(403, "NOT_YOUR_MESSAGE", "Solo puedes borrar tus mensajes")
    db.delete(message)
    db.flush()


def mark_read(db: Session, user_id: UUID, group_id: UUID, message_id: int) -> None:
    get_membership(db, group_id, user_id)
    newest = (
        select(func.coalesce(func.max(CommunityGroupMessage.id), 0))
        .where(CommunityGroupMessage.group_id == group_id)
        .scalar_subquery()
    )
    db.execute(
        update(CommunityGroupMember)
        .where(
            CommunityGroupMember.group_id == group_id, CommunityGroupMember.user_id == user_id
        )
        .values(
            last_read_id=func.greatest(
                CommunityGroupMember.last_read_id, func.least(message_id, newest)
            )
        )
        .execution_options(synchronize_session=False)
    )
