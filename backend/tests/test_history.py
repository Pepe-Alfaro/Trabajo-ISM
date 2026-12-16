from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

from app.core.db import SessionLocal
from app.db.base import (
    Exercise,
    SharedSession,
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)


def test_history_list_pagination_and_volume(auth_client):
    user_client = auth_client(username="elias")
    other_client = auth_client(username="otro")

    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
        db.add_all([bench, squat])
        db.flush()

        shared = SharedSession(user_a_id=user_client.user.id, user_b_id=other_client.user.id)
        db.add(shared)
        db.flush()

        now = datetime.now(UTC)

        # Older finished workout (free workout, shared)
        w1 = Workout(
            user_id=user_client.user.id,
            routine_name=None,
            status=WorkoutStatus.finished,
            started_at=now - timedelta(days=2, hours=1),
            finished_at=now - timedelta(days=2),
            duration_seconds=3600,
            shared_session_id=shared.id,
        )
        # Newer finished workout
        w2 = Workout(
            user_id=user_client.user.id,
            routine_name="Pecho",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=2),
            finished_at=now - timedelta(hours=1),
            duration_seconds=3600,
        )
        # Active workout (must NOT appear in history)
        w_active = Workout(
            user_id=user_client.user.id,
            routine_name="Activo",
            status=WorkoutStatus.active,
            started_at=now,
        )
        # Other user's finished workout (must NOT appear)
        w_other = Workout(
            user_id=other_client.user.id,
            routine_name="Ajeno",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=3),
            finished_at=now - timedelta(hours=2),
            duration_seconds=1800,
        )
        db.add_all([w1, w2, w_active, w_other])
        db.flush()

        we1 = WorkoutExercise(workout_id=w1.id, exercise_id=squat.id, position=0)
        we2 = WorkoutExercise(workout_id=w2.id, exercise_id=bench.id, position=0)
        db.add_all([we1, we2])
        db.flush()

        db.add_all(
            [
                WorkoutSet(workout_exercise_id=we1.id, set_number=1, weight_kg=Decimal("100.00"), reps=5, completed=True),
                WorkoutSet(workout_exercise_id=we1.id, set_number=2, weight_kg=Decimal("100.00"), reps=5, completed=False),
                WorkoutSet(workout_exercise_id=we2.id, set_number=1, weight_kg=Decimal("80.00"), reps=8, completed=True),
                WorkoutSet(workout_exercise_id=we2.id, set_number=2, weight_kg=Decimal("82.50"), reps=6, completed=True),
            ]
        )

    page1 = user_client.get("/api/v1/history", params={"limit": 1, "offset": 0})
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 2
    assert len(body1["items"]) == 1
    assert body1["items"][0]["routine_name"] == "Pecho"
    assert body1["items"][0]["exercise_count"] == 1
    assert body1["items"][0]["completed_sets"] == 2
    assert body1["items"][0]["total_volume_kg"] == 1135.0
    assert body1["items"][0]["is_shared"] is False

    page2 = user_client.get("/api/v1/history", params={"limit": 1, "offset": 1}).json()
    assert page2["total"] == 2
    assert page2["items"][0]["routine_name"] is None
    assert page2["items"][0]["completed_sets"] == 1
    assert page2["items"][0]["total_volume_kg"] == 500.0
    assert page2["items"][0]["is_shared"] is True


def test_history_detail_and_deleted_partner(auth_client):
    elias = auth_client(username="elias")
    aitor = auth_client(username="aitor_g")
    ghost = auth_client(username="temporal")

    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        db.add(bench)
        db.flush()

        s_active = SharedSession(user_a_id=elias.user.id, user_b_id=aitor.user.id)
        s_deleted = SharedSession(user_a_id=ghost.user.id, user_b_id=elias.user.id)
        db.add_all([s_active, s_deleted])
        db.flush()

        now = datetime.now(UTC)
        w_shared = Workout(
            user_id=elias.user.id,
            routine_name="Pecho",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=2),
            finished_at=now - timedelta(hours=1),
            duration_seconds=3600,
            shared_session_id=s_active.id,
        )
        w_deleted_partner = Workout(
            user_id=elias.user.id,
            routine_name="Pecho 2",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(days=1, hours=1),
            finished_at=now - timedelta(days=1),
            duration_seconds=3600,
            shared_session_id=s_deleted.id,
        )
        w_in_progress = Workout(
            user_id=elias.user.id,
            routine_name="En curso",
            status=WorkoutStatus.active,
            started_at=now,
        )
        db.add_all([w_shared, w_deleted_partner, w_in_progress])
        db.flush()

        we = WorkoutExercise(workout_id=w_shared.id, exercise_id=bench.id, position=0)
        db.add(we)
        db.flush()
        db.add(WorkoutSet(workout_exercise_id=we.id, set_number=1, weight_kg=Decimal("80.00"), reps=8, completed=True))

        # Delete ghost user -> ON DELETE SET NULL on shared_sessions
        db.delete(db.get(User, ghost.user.id))

        w_shared_id = w_shared.id
        w_deleted_id = w_deleted_partner.id
        w_active_id = w_in_progress.id

    detail = elias.get(f"/api/v1/history/{w_shared_id}")
    assert detail.status_code == 200
    data = detail.json()
    assert data["shared_with"] == {"user_id": str(aitor.user.id), "username": "aitor_g"}
    assert len(data["exercises"]) == 1
    assert data["exercises"][0]["sets"] == [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": True, "is_drop": False}]

    # Partner deleted account -> "Usuario eliminado"
    deleted_detail = elias.get(f"/api/v1/history/{w_deleted_id}")
    assert deleted_detail.status_code == 200
    assert deleted_detail.json()["shared_with"] == {"user_id": None, "username": "Usuario eliminado"}

    # Other user, active workout, or non-existent -> 404 WORKOUT_NOT_FOUND
    assert aitor.get(f"/api/v1/history/{w_shared_id}").status_code == 404
    assert elias.get(f"/api/v1/history/{w_active_id}").status_code == 404
    missing = elias.get(f"/api/v1/history/{uuid4()}")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "WORKOUT_NOT_FOUND"


def test_history_requires_auth(client):
    assert client.get("/api/v1/history").status_code == 401
    assert client.get(f"/api/v1/history/{uuid4()}").status_code == 401


def test_history_detail_keeps_exercise_and_set_order(auth_client):
    authed = auth_client()
    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
        db.add_all([bench, squat])
        db.flush()
        bench_id, squat_id = bench.id, squat.id

    workout_id = authed.post("/api/v1/workouts", json={"routine_id": None}).json()["id"]
    finished = authed.post(
        f"/api/v1/workouts/{workout_id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": bench_id,
                    "position": 1,
                    "sets": [
                        {"set_number": 2, "weight_kg": 60, "reps": 12, "completed": True, "is_drop": True},
                        {"set_number": 1, "weight_kg": 80, "reps": 8, "completed": True},
                    ],
                },
                {
                    "exercise_id": squat_id,
                    "position": 0,
                    "sets": [{"set_number": 1, "weight_kg": 100, "reps": 5, "completed": True}],
                },
            ],
        },
    )
    assert finished.status_code == 200

    exercises = authed.get(f"/api/v1/history/{workout_id}").json()["exercises"]
    assert [item["exercise"]["id"] for item in exercises] == [squat_id, bench_id]
    assert [(s["set_number"], s["weight_kg"], s["is_drop"]) for s in exercises[1]["sets"]] == [
        (1, 80.0, False),
        (2, 60.0, True),
    ]
