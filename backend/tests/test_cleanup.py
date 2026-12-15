import asyncio
import time
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.core.config import settings
from app.core.db import SessionLocal
from app.db.base import Presence, RequestStatus, TrainingRequest, Workout
from app.main import app
from app.utils import cleanup
from app.utils.cleanup import run_cleanup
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
        assert db.get(Presence, stale_user.user.id).workout_id is None
        assert db.get(Presence, fresh_user.user.id) is not None
        assert db.scalar(select(TrainingRequest.status)) == RequestStatus.cancelled
    assert stale_user.post("/api/v1/workouts", json={"routine_id": None}).status_code == 201


def test_run_cleanup_removes_expired_presences(auth_client):
    expired, visible = auth_client(), auth_client()
    start_visible_workout(expired)
    start_visible_workout(visible)
    with SessionLocal.begin() as db:
        db.execute(
            update(Presence)
            .where(Presence.user_id == expired.user.id)
            .values(updated_at=datetime.now(UTC) - timedelta(minutes=5))
        )

    run_cleanup()

    with SessionLocal() as db:
        assert db.get(Presence, expired.user.id) is None
        assert db.get(Presence, visible.user.id) is not None


def test_cleanup_loop_keeps_running_after_errors(monkeypatch):
    calls = []

    def fake_cleanup():
        calls.append(None)
        if len(calls) == 1:
            raise RuntimeError("fallo")

    monkeypatch.setattr(cleanup, "run_cleanup", fake_cleanup)

    async def run_until_two_calls():
        task = asyncio.create_task(cleanup.cleanup_loop(0))
        while len(calls) < 2:
            await asyncio.sleep(0.01)
        task.cancel()

    asyncio.run(asyncio.wait_for(run_until_two_calls(), timeout=2))
    assert len(calls) >= 2


def test_lifespan_starts_and_stops_cleanup(monkeypatch):
    calls = []
    monkeypatch.setattr(settings, "cleanup_interval_seconds", 0)
    monkeypatch.setattr(cleanup, "run_cleanup", lambda: calls.append(None))
    with TestClient(app):
        deadline = time.monotonic() + 2
        while not calls and time.monotonic() < deadline:
            time.sleep(0.01)
    assert calls
