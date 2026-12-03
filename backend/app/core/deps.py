from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import AccessTokenPayload, decode_access_token
from app.db.models.user import User

DbSession = Annotated[Session, Depends(get_db, scope="function")]

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)


def invalid_token() -> AppError:
    return AppError(401, "INVALID_TOKEN", "Token inválido o caducado")


def get_token_payload(
    token: Annotated[str | None, Depends(oauth2_scheme)],
) -> AccessTokenPayload:
    if token is None:
        raise invalid_token()
    try:
        return decode_access_token(token)
    except jwt.InvalidTokenError as exc:
        raise invalid_token() from exc


TokenPayload = Annotated[AccessTokenPayload, Depends(get_token_payload)]


def get_current_user(db: DbSession, token: TokenPayload) -> User:
    user = db.get(User, token.user_id)
    if user is None:
        raise invalid_token()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
