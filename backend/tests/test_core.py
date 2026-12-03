from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.deps import CurrentUser, DbSession
from app.core.errors import AppError, register_error_handlers
from app.core.security import (
    ALGORITHM,
    create_access_token,
    decode_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)
from app.db.base import Exercise


@pytest.fixture
def probe() -> TestClient:
    probe_app = FastAPI()
    register_error_handlers(probe_app)

    @probe_app.get("/me")
    def me(user: CurrentUser) -> dict[str, str]:
        return {"username": user.username}

    @probe_app.post("/exercise")
    def create_exercise(db: DbSession, fail: bool = False) -> dict[str, int]:
        exercise = Exercise(name="Press banca", muscle_group_id=1)
        db.add(exercise)
        db.flush()
        if fail:
            raise AppError(409, "CONFLICT", "Falla a propósito")
        return {"id": exercise.id}

    return TestClient(probe_app)


def exercise_count() -> int:
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(Exercise))


def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_password_hash_roundtrip():
    password_hash = hash_password("Sentadilla123")
    assert password_hash.startswith("$argon2id$")
    assert verify_password("Sentadilla123", password_hash)
    assert not verify_password("Sentadilla124", password_hash)


def test_access_token_roundtrip():
    user_id, session_id = uuid4(), uuid4()
    payload = decode_access_token(create_access_token(user_id, session_id))
    assert (payload.user_id, payload.session_id) == (user_id, session_id)


def test_refresh_token_is_stored_as_sha256():
    token, token_hash = new_refresh_token()
    assert token != token_hash
    assert len(token_hash) == 64
    assert hash_refresh_token(token) == token_hash


def test_current_user(probe, auth_client):
    authed = auth_client(username="jorge_m")
    response = probe.get("/me", headers=authed.headers)
    assert response.status_code == 200
    assert response.json() == {"username": "jorge_m"}


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer basura"},
        {"Authorization": "Basic dXNlcjpwYXNz"},
        {"Authorization": f"Bearer {create_access_token(uuid4(), uuid4())}"},
        {
            "Authorization": "Bearer "
            + jwt.encode(
                {"sub": str(uuid4()), "sid": str(uuid4()), "exp": datetime.now(UTC) - timedelta(seconds=1)},
                settings.jwt_secret,
                algorithm=ALGORITHM,
            )
        },
        {
            "Authorization": "Bearer "
            + jwt.encode(
                {"sub": str(uuid4()), "sid": str(uuid4()), "exp": datetime.now(UTC) + timedelta(minutes=5)},
                "otra-clave-distinta-de-al-menos-32-bytes",
                algorithm=ALGORITHM,
            )
        },
    ],
    ids=["missing", "garbage", "not-bearer", "unknown-user", "expired", "wrong-secret"],
)
def test_invalid_token(probe, headers):
    response = probe.get("/me", headers=headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


def test_session_commits_before_response(probe):
    assert probe.post("/exercise").status_code == 200
    assert exercise_count() == 1


def test_session_rolls_back_on_error(probe):
    response = probe.post("/exercise", params={"fail": True})
    assert response.status_code == 409
    assert response.json() == {"error": {"code": "CONFLICT", "message": "Falla a propósito", "field": None}}
    assert exercise_count() == 0


def test_auth_clients_are_independent(auth_client):
    a, b = auth_client(), auth_client()
    assert a.user.id != b.user.id
    assert a.headers["Authorization"] != b.headers["Authorization"]
