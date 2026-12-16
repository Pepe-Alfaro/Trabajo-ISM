import pytest
from sqlalchemy import select

from app.core.db import SessionLocal
from app.db.base import Presence, RefreshToken, TrainingRequest, User, Workout
from app.db.models.training_request import RequestStatus

PASSWORD = "Sentadilla123"


def error_code(response):
    return response.json()["error"]["code"]


def refresh(client, token):
    return client.post("/api/v1/auth/refresh", json={"refresh_token": token})


def make_visible(client):
    assert client.post("/api/v1/workouts", json={"routine_id": None}).status_code == 201
    response = client.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    assert response.status_code == 200


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/users/me"),
        ("PATCH", "/api/v1/users/me"),
        ("PUT", "/api/v1/users/me/password"),
        ("DELETE", "/api/v1/users/me"),
    ],
)
def test_requires_auth(client, method, path):
    response = client.request(method, path, json={})
    assert response.status_code == 401
    assert error_code(response) == "INVALID_TOKEN"


def test_get_me(auth_client):
    jorge = auth_client(username="jorge_m", email="jorge@uco.es", height_cm=180, weight_kg=75.5)
    response = jorge.get("/api/v1/users/me")
    assert response.status_code == 200
    body = response.json()
    assert body == {
        "id": str(jorge.user.id),
        "username": "jorge_m",
        "email": "jorge@uco.es",
        "display_name": None,
        "height_cm": 180,
        "weight_kg": 75.5,
        "accepts_requests": True,
        "shares_workouts": True,
        "created_at": body["created_at"],
        "avatar_url": None,
    }


def test_update_me(auth_client):
    jorge = auth_client(username="jorge_m")
    changes = {
        "username": "jorge_mm",
        "email": "nuevo@uco.es",
        "display_name": "Jorge",
        "height_cm": 181,
        "weight_kg": 80.25,
        "accepts_requests": False,
        "shares_workouts": False,
    }
    response = jorge.patch("/api/v1/users/me", json=changes)
    assert response.status_code == 200
    assert response.json() | changes == response.json()
    assert jorge.get("/api/v1/users/me").json() == response.json()


def test_update_me_partial(auth_client):
    jorge = auth_client(username="jorge_m", display_name="Jorge", height_cm=180)
    response = jorge.patch("/api/v1/users/me", json={"display_name": "  ", "height_cm": None})
    assert response.status_code == 200
    body = response.json()
    assert body["username"] == "jorge_m"
    assert body["display_name"] is None
    assert body["height_cm"] is None


def test_update_me_keeps_own_username_with_other_case(auth_client):
    jorge = auth_client(username="jorge_m")
    response = jorge.patch("/api/v1/users/me", json={"username": "Jorge_M"})
    assert response.status_code == 200
    assert response.json()["username"] == "Jorge_M"


@pytest.mark.parametrize(
    ("fields", "code", "field"),
    [
        ({"email": "CARLOS@uco.es"}, "EMAIL_TAKEN", "email"),
        ({"username": "CARLOS_C"}, "USERNAME_TAKEN", "username"),
    ],
)
def test_update_me_taken(auth_client, create_user, fields, code, field):
    create_user(username="carlos_c", email="carlos@uco.es")
    response = auth_client().patch("/api/v1/users/me", json=fields)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == code
    assert response.json()["error"]["field"] == field


@pytest.mark.parametrize(
    "fields",
    [
        {"username": None},
        {"email": None},
        {"accepts_requests": None},
        {"shares_workouts": None},
        {"username": "jo"},
        {"email": "no-es-un-correo"},
        {"display_name": "x" * 61},
        {"height_cm": 49},
        {"height_cm": 261},
        {"weight_kg": 0},
        {"weight_kg": 1000},
        {"weight_kg": 70.123},
    ],
)
def test_update_me_invalid(auth_client, fields):
    assert auth_client().patch("/api/v1/users/me", json=fields).status_code == 422


def test_change_password(client, auth_client):
    jorge = auth_client(username="jorge_m")
    other_session = auth_client(user=jorge.user)
    response = jorge.put(
        "/api/v1/users/me/password",
        json={"current_password": PASSWORD, "new_password": "Peso_muerto456"},
    )
    assert response.status_code == 204
    assert refresh(client, jorge.refresh_token).status_code == 200
    assert refresh(client, other_session.refresh_token).status_code == 401
    login = {"username": "jorge_m", "password": "Peso_muerto456"}
    assert client.post("/api/v1/auth/login", data=login).status_code == 200


def test_change_password_wrong_current(auth_client):
    response = auth_client().put(
        "/api/v1/users/me/password",
        json={"current_password": "Incorrecta123", "new_password": "Peso_muerto456"},
    )
    assert response.status_code == 403
    assert response.json()["error"] == {
        "code": "WRONG_PASSWORD",
        "message": "Contraseña incorrecta",
        "field": "current_password",
    }


@pytest.mark.parametrize("new_password", ["Corta12", "sinnumeros", "12345678"])
def test_change_password_weak(auth_client, new_password):
    response = auth_client().put(
        "/api/v1/users/me/password",
        json={"current_password": PASSWORD, "new_password": new_password},
    )
    assert response.status_code == 422


def test_delete_me(auth_client):
    jorge, carlos = auth_client(), auth_client()
    make_visible(jorge)
    make_visible(carlos)
    request = carlos.post("/api/v1/social/requests", json={"receiver_id": str(jorge.user.id)})
    assert request.status_code == 201

    response = jorge.request("DELETE", "/api/v1/users/me", json={"password": PASSWORD})
    assert response.status_code == 204
    assert jorge.get("/api/v1/users/me").status_code == 401
    with SessionLocal() as db:
        assert db.get(User, jorge.user.id) is None
        assert db.scalar(select(RefreshToken).where(RefreshToken.user_id == jorge.user.id)) is None
        assert db.scalar(select(Workout).where(Workout.user_id == jorge.user.id)) is None
        assert db.get(Presence, jorge.user.id) is None
        assert db.scalar(select(TrainingRequest)) is None
        assert db.get(User, carlos.user.id) is not None


def test_delete_me_wrong_password(auth_client):
    jorge = auth_client()
    response = jorge.request("DELETE", "/api/v1/users/me", json={"password": "Incorrecta123"})
    assert response.status_code == 403
    assert response.json()["error"]["field"] == "password"
    assert jorge.get("/api/v1/users/me").status_code == 200


def test_logout_deactivates_visibility(auth_client):
    jorge, carlos = auth_client(), auth_client()
    make_visible(jorge)
    make_visible(carlos)
    request = carlos.post("/api/v1/social/requests", json={"receiver_id": str(jorge.user.id)})
    assert request.status_code == 201

    response = jorge.post("/api/v1/auth/logout", json={"refresh_token": jorge.refresh_token})
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.get(Presence, jorge.user.id) is None
        assert db.get(Presence, carlos.user.id) is not None
        assert db.scalar(select(TrainingRequest.status)) == RequestStatus.cancelled
