from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, update

from app.core.db import SessionLocal
from app.db.models.exercise import Exercise
from app.db.models.presence import Presence
from app.db.models.training_request import RequestStatus, TrainingRequest
from app.utils.social_service import cleanup_expired_presences, on_user_deleted


def _start_workout(client) -> str:
    res = client.post("/api/v1/workouts", json={"routine_id": None})
    assert res.status_code == 201
    return res.json()["id"]


def test_visibility_endpoints_require_auth(client) -> None:
    assert client.get("/api/v1/social/visibility").status_code == 401
    assert (
        client.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77}).status_code
        == 401
    )
    assert (
        client.put("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77}).status_code
        == 401
    )
    assert client.delete("/api/v1/social/visibility").status_code == 401


def test_visibility_without_workout_and_valid_coords(auth_client) -> None:
    carlos = auth_client(username="carlos_vis")

    initial = carlos.get("/api/v1/social/visibility")
    assert initial.status_code == 200
    assert initial.json() == {"visible": False}

    no_workout = carlos.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    assert no_workout.status_code == 200
    assert carlos.get("/api/v1/social/visibility").json()["visible"] is True
    with SessionLocal() as db:
        assert db.get(Presence, carlos.user.id).workout_id is None

    workout_id = _start_workout(carlos)
    heartbeat = carlos.put("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    assert heartbeat.status_code == 200
    with SessionLocal() as db:
        assert str(db.get(Presence, carlos.user.id).workout_id) == workout_id

    bad_lat = carlos.post("/api/v1/social/visibility", json={"lat": 95.0, "lon": -4.77})
    assert bad_lat.status_code == 422

    bad_lon = carlos.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": 181.0})
    assert bad_lon.status_code == 422

    bad_mg = carlos.post(
        "/api/v1/social/visibility",
        json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 999},
    )
    assert bad_mg.status_code == 422
    assert bad_mg.json()["error"]["code"] == "MUSCLE_GROUP_NOT_FOUND"


def test_visibility_lifecycle_upsert_update_expire_and_delete(auth_client) -> None:
    carlos = auth_client(username="carlos_life")
    other = auth_client(username="other_life")
    _start_workout(carlos)
    _start_workout(other)

    # PUT before POST -> 404 NOT_VISIBLE
    put_missing = carlos.put(
        "/api/v1/social/visibility",
        json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1},
    )
    assert put_missing.status_code == 404
    assert put_missing.json()["error"]["code"] == "NOT_VISIBLE"

    # Activate visibility (POST)
    activated = carlos.post(
        "/api/v1/social/visibility",
        json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 6},
    )
    assert activated.status_code == 200
    body = activated.json()
    assert body["visible"] is True
    assert body["muscle_group"] == {"id": 6, "name": "Cuádriceps"}
    assert "updated_at" in body

    # Upsert via POST updates muscle_group to null
    upserted = carlos.post(
        "/api/v1/social/visibility",
        json={"lat": 37.8801, "lon": -4.7701, "muscle_group_id": None},
    )
    assert upserted.status_code == 200
    assert upserted.json()["muscle_group"] is None

    # Heartbeat via PUT
    updated = carlos.put(
        "/api/v1/social/visibility",
        json={"lat": 37.8802, "lon": -4.7702, "muscle_group_id": 1},
    )
    assert updated.status_code == 200
    assert updated.json()["muscle_group"] == {"id": 1, "name": "Pecho"}

    # GET reflects active visibility
    fetched = carlos.get("/api/v1/social/visibility")
    assert fetched.status_code == 200
    assert fetched.json()["visible"] is True
    assert fetched.json()["muscle_group"] == {"id": 1, "name": "Pecho"}

    # Make other visible and create a pending request from carlos -> other
    assert (
        other.post(
            "/api/v1/social/visibility",
            json={"lat": 37.8802, "lon": -4.7702, "muscle_group_id": 2},
        ).status_code
        == 200
    )
    req_res = carlos.post(
        "/api/v1/social/requests",
        json={"receiver_id": str(other.user.id), "message": "¿Entrenamos?"},
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    # DELETE /visibility removes presence and cancels pending request (idempotent)
    assert carlos.delete("/api/v1/social/visibility").status_code == 204
    assert carlos.delete("/api/v1/social/visibility").status_code == 204
    assert carlos.get("/api/v1/social/visibility").json() == {"visible": False}

    with SessionLocal() as db:
        assert db.get(Presence, carlos.user.id) is None
        req = db.get(TrainingRequest, req_id)
        assert req is not None
        assert req.status == RequestStatus.cancelled


def test_expired_presence_ignored_and_cleaned_up(auth_client) -> None:
    carlos = auth_client(username="carlos_exp")
    other = auth_client(username="other_exp")
    _start_workout(carlos)
    _start_workout(other)

    assert (
        carlos.post(
            "/api/v1/social/visibility",
            json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1},
        ).status_code
        == 200
    )
    assert (
        other.post(
            "/api/v1/social/visibility",
            json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 2},
        ).status_code
        == 200
    )
    req_res = carlos.post(
        "/api/v1/social/requests",
        json={"receiver_id": str(other.user.id)},
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    # Simulate 4 minutes without heartbeat
    with SessionLocal.begin() as db:
        db.execute(
            update(Presence)
            .where(Presence.user_id == carlos.user.id)
            .values(updated_at=datetime.now(UTC) - timedelta(minutes=4))
        )

    assert carlos.get("/api/v1/social/visibility").json() == {"visible": False}
    assert (
        carlos.put(
            "/api/v1/social/visibility",
            json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1},
        ).status_code
        == 404
    )

    with SessionLocal.begin() as db:
        cleaned = cleanup_expired_presences(db)
        assert cleaned == 1

    with SessionLocal() as db:
        assert db.get(Presence, carlos.user.id) is None
        assert db.get(Presence, other.user.id) is not None
        req = db.get(TrainingRequest, req_id)
        assert req is not None
        assert req.status == RequestStatus.cancelled


def test_finish_and_discard_workout_keep_visibility_and_on_user_deleted(auth_client) -> None:
    carlos = auth_client(username="carlos_w_vis")
    partner = auth_client(username="partner_w_vis")

    with SessionLocal.begin() as db:
        ex = Exercise(name="Press banca social", muscle_group_id=1, equipment="barra")
        db.add(ex)
        db.flush()
        ex_id = ex.id

    w_id = _start_workout(carlos)
    _start_workout(partner)

    carlos.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    partner.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    req = carlos.post("/api/v1/social/requests", json={"receiver_id": str(partner.user.id)})
    assert req.status_code == 201

    fin = carlos.post(
        f"/api/v1/workouts/{w_id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": ex_id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": True}],
                }
            ],
        },
    )
    assert fin.status_code == 200
    assert carlos.get("/api/v1/social/visibility").json()["visible"] is True
    with SessionLocal() as db:
        assert db.get(Presence, carlos.user.id).workout_id is None
        assert db.get(TrainingRequest, UUID(req.json()["id"])).status == RequestStatus.cancelled

    w2_id = _start_workout(carlos)
    carlos.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    req2 = carlos.post("/api/v1/social/requests", json={"receiver_id": str(partner.user.id)})
    assert req2.status_code == 201
    assert carlos.delete(f"/api/v1/workouts/{w2_id}").status_code == 204
    assert carlos.get("/api/v1/social/visibility").json()["visible"] is True
    with SessionLocal() as db:
        assert db.get(Presence, carlos.user.id).workout_id is None

    with SessionLocal.begin() as db:
        on_user_deleted(db, partner.user.id)
    with SessionLocal() as db:
        assert db.scalar(select(Presence).where(Presence.user_id == partner.user.id)) is None
