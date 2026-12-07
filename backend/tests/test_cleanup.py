from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.core.db import SessionLocal
from app.db.base import Presence, RequestStatus, TrainingRequest, Workout
from app.utils.workouts_service import cleanup_stale_active_workouts


def start_visible_workout(client) -> str:
    response = client.post("/api/v1/workouts", json={"routine_id": None})
    assert response.status_code == 201
    visibility = client.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    assert visibility.status_code == 200
    return response.json()["id"]


def test_cleanup_stale_active_workouts(auth_client):
    stale_user, fresh_user = auth_client(), auth_client()
    stale_id = start_visible_workout(stale_user)
    fresh_id = start_visible_workout(fresh_user)
    request = fresh_user.post(
        "/api/v1/social/requests", json={"receiver_id": str(stale_user.user.id)}
    )
    assert request.status_code == 201
    with SessionLocal.begin() as db:
        db.execute(
            update(Workout)
            .where(Workout.id == stale_id)
            .values(started_at=datetime.now(UTC) - timedelta(hours=13))
        )

    with SessionLocal.begin() as db:
        assert cleanup_stale_active_workouts(db) == 1

    with SessionLocal() as db:
        assert db.get(Workout, stale_id) is None
        assert db.get(Workout, fresh_id) is not None
        assert db.get(Presence, stale_user.user.id) is None
        assert db.get(Presence, fresh_user.user.id) is not None
        assert db.scalar(select(TrainingRequest.status)) == RequestStatus.cancelled
    assert stale_user.post("/api/v1/workouts", json={"routine_id": None}).status_code == 201
