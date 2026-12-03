from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.core.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    refresh_token_expiry,
    verify_password,
)
from app.db.base import RefreshToken, User
from app.models.auth import RefreshRequest, RegisterRequest, TokenResponse, UserPublic

router = APIRouter(prefix="/auth", tags=["auth"])

DUMMY_PASSWORD_HASH = hash_password("dummy-password-1")

TAKEN = {
    "email": AppError(409, "EMAIL_TAKEN", "Ese correo ya está registrado", "email"),
    "username": AppError(409, "USERNAME_TAKEN", "Ese nombre de usuario ya existe", "username"),
}
UNIQUE_CONSTRAINTS = {"uq_users_email_lower": "email", "uq_users_username_lower": "username"}


def invalid_credentials() -> AppError:
    return AppError(401, "INVALID_CREDENTIALS", "Credenciales inválidas")


def invalid_refresh() -> AppError:
    return AppError(401, "INVALID_REFRESH", "Sesión caducada, vuelve a iniciar sesión")


def issue_tokens(db: Session, user: User) -> TokenResponse:
    refresh_token, token_hash = new_refresh_token()
    session = RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=refresh_token_expiry())
    db.add(session)
    db.flush()
    return TokenResponse(
        access_token=create_access_token(user.id, session.id),
        refresh_token=refresh_token,
        user=UserPublic.model_validate(user),
    )


def is_taken(db: Session, column, value: str) -> bool:
    return db.scalar(select(User.id).where(func.lower(column) == value.lower())) is not None


@router.post("/register", status_code=201)
def register(body: RegisterRequest, db: DbSession) -> TokenResponse:
    if is_taken(db, User.email, body.email):
        raise TAKEN["email"]
    if is_taken(db, User.username, body.username):
        raise TAKEN["username"]
    user = User(
        username=body.username,
        email=body.email,
        password_hash=hash_password(body.password),
        privacy_accepted_at=func.now(),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        field = UNIQUE_CONSTRAINTS.get(getattr(exc.orig.diag, "constraint_name", None))
        if field is None:
            raise
        raise TAKEN[field] from exc
    return issue_tokens(db, user)


@router.post("/login")
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession) -> TokenResponse:
    identifier = form.username.strip().lower()
    user = db.scalar(
        select(User).where(
            or_(func.lower(User.email) == identifier, func.lower(User.username) == identifier)
        )
    )
    if user is None:
        verify_password(form.password, DUMMY_PASSWORD_HASH)
        raise invalid_credentials()
    if not verify_password(form.password, user.password_hash):
        raise invalid_credentials()
    return issue_tokens(db, user)


@router.post("/refresh")
def refresh(body: RefreshRequest, db: DbSession) -> TokenResponse:
    session = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(body.refresh_token))
        .with_for_update()
    )
    if session is None:
        raise invalid_refresh()
    if session.revoked_at is not None:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == session.user_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=func.now())
        )
        db.commit()
        raise invalid_refresh()
    if session.expires_at <= datetime.now(UTC):
        raise invalid_refresh()
    session.revoked_at = func.now()
    return issue_tokens(db, db.get(User, session.user_id))


@router.post("/logout", status_code=204)
def logout(body: RefreshRequest, user: CurrentUser, db: DbSession) -> None:
    db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_refresh_token(body.refresh_token),
            RefreshToken.user_id == user.id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=func.now())
    )
