import base64
import hashlib
import hmac
import json
import time
from typing import Annotated
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.errors import AppError
from app.db.models.user import User

try:
    # Cuando Jorge suba app/core/deps.py, se usará directamente su dependencia.
    from app.core.deps import CurrentUser, get_current_user  # type: ignore[import-not-found]
except ImportError:
    _bearer_scheme = HTTPBearer(auto_error=False)

    def _b64url_decode(data: str) -> bytes:
        padding = "=" * (-len(data) % 4)
        return base64.urlsafe_b64decode(data + padding)

    def _decode_access_token(token: str) -> UUID:
        parts = token.split(".")
        if len(parts) != 3:
            raise AppError(401, "INVALID_TOKEN", "Token inválido")

        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            settings.jwt_secret.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        try:
            actual_sig = _b64url_decode(sig_b64)
            payload = json.loads(_b64url_decode(payload_b64))
        except (ValueError, json.JSONDecodeError) as exc:
            raise AppError(401, "INVALID_TOKEN", "Token inválido") from exc

        if not hmac.compare_digest(actual_sig, expected_sig):
            raise AppError(401, "INVALID_TOKEN", "Token inválido")

        exp = payload.get("exp")
        if isinstance(exp, (int, float)) and time.time() > exp:
            raise AppError(401, "INVALID_TOKEN", "Token caducado")

        sub = payload.get("sub")
        if not sub:
            raise AppError(401, "INVALID_TOKEN", "Token inválido")
        try:
            return UUID(str(sub))
        except ValueError as exc:
            raise AppError(401, "INVALID_TOKEN", "Token inválido") from exc

    def get_current_user(
        credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
        db: Annotated[Session, Depends(get_db)],
    ) -> User:
        if credentials is None or credentials.scheme.lower() != "bearer":
            raise AppError(401, "INVALID_TOKEN", "Autenticación requerida")

        user_id = _decode_access_token(credentials.credentials)
        user = db.get(User, user_id)
        if user is None:
            raise AppError(401, "INVALID_TOKEN", "Usuario no encontrado")
        return user

    CurrentUser = Annotated[User, Depends(get_current_user)]
