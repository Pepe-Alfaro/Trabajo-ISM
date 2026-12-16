from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response, UploadFile
from sqlalchemy import func, update

from app.core.deps import CurrentUser, DbSession, TokenPayload
from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.db.base import RefreshToken, User, UserAvatar
from app.models.groups import GroupFeedResponse
from app.models.people import PersonProfileOut
from app.models.users import AccountDelete, PasswordChange, UserProfile, UserUpdate
from app.utils import groups_service, people_service, social_service
from app.utils.accounts import TAKEN, flush_user, is_taken
from app.utils.exercises import delete_unused_orphans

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
    groups_service.on_user_deleted(db, user.id)
    db.delete(user)
    db.flush()
    delete_unused_orphans(db)


MAX_AVATAR_BYTES = 1_500_000
AVATAR_SIGNATURES = {
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/webp": (b"RIFF",),
}


@router.put("/me/avatar")
def upload_avatar(file: UploadFile, user: CurrentUser, db: DbSession) -> UserProfile:
    content_type = (file.content_type or "").lower()
    if content_type not in AVATAR_SIGNATURES:
        raise AppError(415, "UNSUPPORTED_IMAGE", "La foto debe ser JPG, PNG o WebP", "file")
    data = file.file.read(MAX_AVATAR_BYTES + 1)
    if len(data) > MAX_AVATAR_BYTES:
        raise AppError(413, "IMAGE_TOO_LARGE", "La foto es demasiado grande", "file")
    if not data.startswith(AVATAR_SIGNATURES[content_type]) or (
        content_type == "image/webp" and data[8:12] != b"WEBP"
    ):
        raise AppError(415, "UNSUPPORTED_IMAGE", "El archivo no es una imagen válida", "file")

    now = datetime.now(UTC)
    avatar = db.get(UserAvatar, user.id)
    if avatar is None:
        db.add(UserAvatar(user_id=user.id, content_type=content_type, data=data, updated_at=now))
    else:
        avatar.content_type = content_type
        avatar.data = data
        avatar.updated_at = now
    user.avatar_updated_at = now
    flush_user(db)
    db.refresh(user)
    return UserProfile.model_validate(user)


@router.delete("/me/avatar")
def delete_avatar(user: CurrentUser, db: DbSession) -> UserProfile:
    avatar = db.get(UserAvatar, user.id)
    if avatar is not None:
        db.delete(avatar)
    user.avatar_updated_at = None
    flush_user(db)
    db.refresh(user)
    return UserProfile.model_validate(user)


@router.get("/{user_id}/profile")
def get_person_profile(user_id: UUID, db: DbSession, user: CurrentUser) -> PersonProfileOut:
    return people_service.get_profile(db, user.id, user_id)


@router.get("/{user_id}/workouts")
def list_person_workouts(
    user_id: UUID,
    db: DbSession,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> GroupFeedResponse:
    return people_service.list_workouts(db, user.id, user_id, limit, offset)


@router.get("/{user_id}/avatar")
def get_avatar(user_id: UUID, db: DbSession) -> Response:
    avatar = db.get(UserAvatar, user_id)
    if avatar is None:
        raise AppError(404, "AVATAR_NOT_FOUND", "Sin foto de perfil")
    return Response(
        content=avatar.data,
        media_type=avatar.content_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )

