import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.models.routine import Routine
from app.db.models.workout import Workout, WorkoutStatus


def test_get_active_workout_requires_auth(client: TestClient) -> None:
    res = client.get("/api/v1/workouts/active")
    assert res.status_code == 401


def test_get_active_workout_returns_404_when_none(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_no_active")
    other = make_user("other_with_active")

    now = datetime.now(UTC)
    db_session.add_all(
        [
            Workout(
                id=uuid.uuid4(),
                user_id=user.id,
                routine_name="Antigua",
                status=WorkoutStatus.finished,
                started_at=now - timedelta(hours=2),
                finished_at=now - timedelta(hours=1),
                duration_seconds=3600,
            ),
            Workout(
                id=uuid.uuid4(),
                user_id=other.id,
                routine_name="Del otro",
                status=WorkoutStatus.active,
                started_at=now,
            ),
        ]
    )
    db_session.commit()

    res = client.get("/api/v1/workouts/active", headers=auth_headers(user))
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NO_ACTIVE_WORKOUT"


def test_get_active_workout_returns_current_session(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_active")
    routine = Routine(id=uuid.uuid4(), user_id=user.id, name="Empuje A")
    db_session.add(routine)
    db_session.commit()

    started = client.post(
        "/api/v1/workouts",
        json={"routine_id": str(routine.id)},
        headers=auth_headers(user),
    )
    assert started.status_code == 201
    workout_id = started.json()["id"]

    res = client.get("/api/v1/workouts/active", headers=auth_headers(user))
    assert res.status_code == 200
    data = res.json()
    assert data["id"] == workout_id
    assert data["routine_id"] == str(routine.id)
    assert data["routine_name"] == "Empuje A"
    assert data["started_at"] == started.json()["started_at"]
