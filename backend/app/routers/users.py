from fastapi import APIRouter
from sqlalchemy import func, update

from app.core.deps import CurrentUser, DbSession, TokenPayload
from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.db.base import RefreshToken, User
from app.models.users import AccountDelete, PasswordChange, UserProfile, UserUpdate
from app.utils import social_service
from app.utils.accounts import TAKEN, flush_user, is_taken

router = APIRouter(prefix="/users", tags=["users"])


def wrong_password(field: str) -> AppError:
    return AppError(403, "WRONG_PASSWORD", "Contraseña incorrecta", field)


@router.get("/me")
def get_me(user: CurrentUser) -> UserProfile:
    return UserProfile.model_validate(user)


@router.patch("/me")
def update_me(body: UserUpdate, user: CurrentUser, db: DbSession) -> UserProfile:
    changes = body.model_dump(exclude_unset=True)
    for field in ("email", "username"):
        if field in changes and is_taken(db, getattr(User, field), changes[field], user.id):
            raise TAKEN[field]
    for field, value in changes.items():
        setattr(user, field, value)
    flush_user(db)
    db.refresh(user)
    return UserProfile.model_validate(user)


@router.put("/me/password", status_code=204)
def change_password(
    body: PasswordChange, user: CurrentUser, token: TokenPayload, db: DbSession
) -> None:
    if not verify_password(body.current_password, user.password_hash):
        raise wrong_password("current_password")
    user.password_hash = hash_password(body.new_password)
    db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.user_id == user.id,
            RefreshToken.id != token.session_id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=func.now())
    )


@router.delete("/me", status_code=204)
def delete_me(body: AccountDelete, user: CurrentUser, db: DbSession) -> None:
    if not verify_password(body.password, user.password_hash):
        raise wrong_password("password")
    social_service.on_user_deleted(db, user.id)
    db.delete(user)
