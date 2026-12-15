from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import User

TAKEN = {
    "email": AppError(409, "EMAIL_TAKEN", "Ese correo ya está registrado", "email"),
    "username": AppError(409, "USERNAME_TAKEN", "Ese nombre de usuario ya existe", "username"),
}
UNIQUE_CONSTRAINTS = {"uq_users_email_lower": "email", "uq_users_username_lower": "username"}


def is_taken(db: Session, column, value: str, exclude_id: UUID | None = None) -> bool:
    query = select(User.id).where(func.lower(column) == value.lower())
    if exclude_id is not None:
        query = query.where(User.id != exclude_id)
    return db.scalar(query) is not None


def flush_user(db: Session) -> None:
    try:
        db.flush()
    except IntegrityError as exc:
        field = UNIQUE_CONSTRAINTS.get(getattr(exc.orig.diag, "constraint_name", None))
        if field is None:
            raise
        raise TAKEN[field] from exc
