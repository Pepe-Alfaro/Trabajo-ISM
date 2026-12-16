from datetime import UTC, datetime, timedelta

from app.core.db import SessionLocal
from app.db.models.exercise import Exercise


def _start_workout(client) -> str:
    res = client.post("/api/v1/workouts", json={"routine_id": None})
    assert res.status_code == 201
    return res.json()["id"]


def _pair(auth_client):
    user_a = auth_client(username="pair_a")
    user_b = auth_client(username="pair_b")
    workout_a = _start_workout(user_a)
    workout_b = _start_workout(user_b)
    user_a.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    user_b.post("/api/v1/social/visibility", json={"lat": 37.8802, "lon": -4.77})
    req = user_a.post("/api/v1/social/requests", json={"receiver_id": str(user_b.user.id)})
    assert req.status_code == 201
    accepted = user_b.post(f"/api/v1/social/requests/{req.json()['id']}/accept")
    assert accepted.status_code == 200
    return user_a, user_b, workout_a, workout_b


def test_session_endpoints_require_auth(client) -> None:
    assert client.get("/api/v1/social/session").status_code == 401
    assert client.put("/api/v1/social/session/progress", json={}).status_code == 401
    assert client.post("/api/v1/social/session/leave").status_code == 401


def test_session_is_empty_without_shared_workout(auth_client) -> None:
    user = auth_client(username="solo_user")
    assert user.get("/api/v1/social/session").json() == {"session": None}
    assert user.put("/api/v1/social/session/progress", json={}).status_code == 409
    _start_workout(user)
    assert user.get("/api/v1/social/session").json() == {"session": None}
    assert user.put("/api/v1/social/session/progress", json={"total_sets": 3}).status_code == 204
    assert user.post("/api/v1/social/session/leave").status_code == 404


def test_both_users_see_session_and_partner_progress(auth_client) -> None:
    user_a, user_b, _, _ = _pair(auth_client)

    session_a = user_a.get("/api/v1/social/session").json()["session"]
    session_b = user_b.get("/api/v1/social/session").json()["session"]
    assert session_a["id"] == session_b["id"]
    assert session_a["partner"]["username"] == "pair_b"
    assert session_b["partner"]["username"] == "pair_a"
    assert session_a["partner_status"] == "training"
    assert session_a["partner_progress"]["updated_at"] is None
    assert session_a["partner_progress"]["exercises"] == []

    resting_until = datetime.now(UTC) + timedelta(seconds=90)
    res = user_b.put(
        "/api/v1/social/session/progress",
        json={
            "current_exercise": "  Sentadilla  ",
            "completed_sets": 3,
            "total_sets": 12,
            "resting_until": resting_until.isoformat(),
            "exercises": [
                {
                    "name": "Sentadilla",
                    "sets": [
                        {"weight_kg": 100, "reps": 8, "completed": True},
                        {"weight_kg": 100, "reps": None, "completed": False},
                    ],
                }
            ],
        },
    )
    assert res.status_code == 204

    progress = user_a.get("/api/v1/social/session").json()["session"]["partner_progress"]
    assert progress["current_exercise"] == "Sentadilla"
    assert progress["completed_sets"] == 3
    assert progress["total_sets"] == 12
    assert progress["resting_until"] is not None
    assert progress["updated_at"] is not None
    assert progress["workout_started_at"] is not None
    assert progress["exercises"] == [
        {
            "name": "Sentadilla",
            "sets": [
                {"weight_kg": 100.0, "reps": 8, "completed": True},
                {"weight_kg": 100.0, "reps": None, "completed": False},
            ],
        }
    ]


def test_partner_finishing_is_reported(auth_client) -> None:
    user_a, user_b, _, workout_b = _pair(auth_client)
    with SessionLocal.begin() as db:
        exercise = Exercise(name="Remo sesión compartida", muscle_group_id=2, equipment="barra")
        db.add(exercise)
        db.flush()
        exercise_id = exercise.id

    finished = user_b.post(
        f"/api/v1/workouts/{workout_b}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": exercise_id,
                    "position": 0,
                    "sets": [{"set_number": 1, "weight_kg": 60, "reps": 10, "completed": True}],
                }
            ],
        },
    )
    assert finished.status_code == 200
    assert finished.json()["is_shared"] is True

    session = user_a.get("/api/v1/social/session").json()["session"]
    assert session["partner_status"] == "finished"
    assert session["partner_progress"] is None
    assert user_b.get("/api/v1/social/session").json() == {"session": None}


def test_leave_ends_session_for_both(auth_client) -> None:
    user_a, user_b, _, _ = _pair(auth_client)

    assert user_a.post("/api/v1/social/session/leave").status_code == 204
    assert user_a.get("/api/v1/social/session").json() == {"session": None}

    session_b = user_b.get("/api/v1/social/session").json()["session"]
    assert session_b["partner_status"] == "left"
    assert session_b["partner_progress"] is None

    assert user_b.post("/api/v1/social/session/leave").status_code == 204
    assert user_b.get("/api/v1/social/session").json()["session"]["partner_status"] == "left"


def test_session_survives_partner_deleting_the_account(auth_client) -> None:
    user_a, user_b, _, _ = _pair(auth_client)
    deleted = user_b.request("DELETE", "/api/v1/users/me", json={"password": "Sentadilla123"})
    assert deleted.status_code == 204

    session = user_a.get("/api/v1/social/session").json()["session"]
    assert session["partner"]["username"] == "Usuario eliminado"
    assert session["partner_status"] == "left"
    assert session["partner_progress"] is None


def test_progress_never_reports_more_completed_than_total(auth_client) -> None:
    user_a, user_b, _, _ = _pair(auth_client)
    res = user_b.put("/api/v1/social/session/progress", json={"completed_sets": 9, "total_sets": 4})
    assert res.status_code == 204
    progress = user_a.get("/api/v1/social/session").json()["session"]["partner_progress"]
    assert (progress["completed_sets"], progress["total_sets"]) == (4, 4)
