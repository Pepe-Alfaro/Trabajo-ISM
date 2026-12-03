from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.core.db import SessionLocal
from app.core.security import decode_access_token, hash_refresh_token
from app.db.base import RefreshToken, User
from app.routers import auth

PASSWORD = "Sentadilla123"


def register(client, **fields):
    body = {"username": "jorge_m", "email": "jorge@uco.es", "password": PASSWORD, "accept_privacy": True}
    return client.post("/api/v1/auth/register", json=body | fields)


def login(client, username, password=PASSWORD):
    return client.post("/api/v1/auth/login", data={"username": username, "password": password})


def refresh(client, token):
    return client.post("/api/v1/auth/refresh", json={"refresh_token": token})


def error_code(response):
    return response.json()["error"]["code"]


def test_register(client):
    response = register(client)
    assert response.status_code == 201
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["username"] == "jorge_m"
    assert body["user"]["email"] == "jorge@uco.es"
    assert body["user"]["display_name"] is None
    assert str(decode_access_token(body["access_token"]).user_id) == body["user"]["id"]
    with SessionLocal() as db:
        user = db.scalar(select(User))
        assert user.privacy_accepted_at is not None
        assert user.password_hash != PASSWORD


@pytest.mark.parametrize(
    ("fields", "code", "field"),
    [
        ({"username": "otro", "email": "JORGE@uco.es"}, "EMAIL_TAKEN", "email"),
        ({"username": "JORGE_M", "email": "otro@uco.es"}, "USERNAME_TAKEN", "username"),
    ],
)
def test_register_duplicate(client, fields, code, field):
    register(client)
    response = register(client, **fields)
    assert response.status_code == 409
    assert response.json()["error"] == {"code": code, "message": response.json()["error"]["message"], "field": field}


def test_register_duplicate_race(client, monkeypatch):
    register(client)
    monkeypatch.setattr(auth, "is_taken", lambda *args: False)
    response = register(client, username="otro")
    assert response.status_code == 409
    assert error_code(response) == "EMAIL_TAKEN"


@pytest.mark.parametrize(
    "fields",
    [
        {"accept_privacy": False},
        {"username": "jo"},
        {"username": "jorge m"},
        {"username": "j" * 31},
        {"email": "no-es-un-correo"},
        {"password": "Corta12"},
        {"password": "sinnumeros"},
        {"password": "12345678"},
        {"password": "a1" * 65},
    ],
)
def test_register_invalid(client, fields):
    assert register(client, **fields).status_code == 422


@pytest.mark.parametrize("identifier", ["jorge@uco.es", "JORGE@UCO.ES", "jorge_m", "Jorge_M"])
def test_login(client, identifier):
    register(client)
    response = login(client, identifier)
    assert response.status_code == 200
    assert response.json()["user"]["username"] == "jorge_m"


@pytest.mark.parametrize(("identifier", "password"), [("jorge_m", "Incorrecta123"), ("nadie", PASSWORD)])
def test_login_invalid(client, identifier, password):
    register(client)
    response = login(client, identifier, password)
    assert response.status_code == 401
    assert response.json()["error"] == {
        "code": "INVALID_CREDENTIALS",
        "message": "Credenciales inválidas",
        "field": None,
    }


def test_refresh_rotates(client):
    old = register(client).json()
    response = refresh(client, old["refresh_token"])
    assert response.status_code == 200
    new = response.json()
    assert new["refresh_token"] != old["refresh_token"]
    assert new["user"] == old["user"]
    assert refresh(client, new["refresh_token"]).status_code == 200


def test_refresh_reuse_revokes_all(client):
    old = register(client).json()
    new = refresh(client, old["refresh_token"]).json()
    other_session = login(client, "jorge_m").json()
    response = refresh(client, old["refresh_token"])
    assert response.status_code == 401
    assert error_code(response) == "INVALID_REFRESH"
    assert refresh(client, new["refresh_token"]).status_code == 401
    assert refresh(client, other_session["refresh_token"]).status_code == 401


def test_refresh_expired(client):
    token = register(client).json()["refresh_token"]
    with SessionLocal.begin() as db:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.token_hash == hash_refresh_token(token))
            .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
    response = refresh(client, token)
    assert response.status_code == 401
    assert error_code(response) == "INVALID_REFRESH"


def test_refresh_unknown(client):
    response = refresh(client, "no-existe")
    assert response.status_code == 401
    assert error_code(response) == "INVALID_REFRESH"


def test_logout(client):
    body = register(client).json()
    headers = {"Authorization": f"Bearer {body['access_token']}"}
    response = client.post("/api/v1/auth/logout", json={"refresh_token": body["refresh_token"]}, headers=headers)
    assert response.status_code == 204
    assert refresh(client, body["refresh_token"]).status_code == 401


def test_logout_does_not_touch_other_users(auth_client):
    jorge, carlos = auth_client(), auth_client()
    response = jorge.post("/api/v1/auth/logout", json={"refresh_token": carlos.refresh_token})
    assert response.status_code == 204
    assert refresh(carlos, carlos.refresh_token).status_code == 200


def test_logout_requires_auth(client):
    response = client.post("/api/v1/auth/logout", json={"refresh_token": "x"})
    assert response.status_code == 401
    assert error_code(response) == "INVALID_TOKEN"
