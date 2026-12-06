import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.models.shared_session import SharedSession
from app.db.models.workout import Workout, WorkoutStatus
from app.utils import social_service


def test_discard_workout_requires_auth(client: TestClient) -> None:
    res = client.delete(f"/api/v1/workouts/{uuid.uuid4()}")
    assert res.status_code == 401


def test_discard_workout_not_found_or_not_owned(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    owner = make_user("discard_owner")
    other = make_user("discard_other")
    workout = Workout(
        id=uuid.uuid4(),
        user_id=owner.id,
        status=WorkoutStatus.active,
        started_at=datetime.now(UTC),
    )
    db_session.add(workout)
    db_session.commit()

    res_missing = client.delete(f"/api/v1/workouts/{uuid.uuid4()}", headers=auth_headers(other))
    assert res_missing.status_code == 404
    assert res_missing.json()["error"]["code"] == "WORKOUT_NOT_FOUND"

    res_other = client.delete(f"/api/v1/workouts/{workout.id}", headers=auth_headers(other))
    assert res_other.status_code == 404
    assert res_other.json()["error"]["code"] == "WORKOUT_NOT_FOUND"


def test_discard_finished_workout_returns_409(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("discard_finished")
    now = datetime.now(UTC)
    workout = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        status=WorkoutStatus.finished,
        started_at=now - timedelta(hours=1),
        finished_at=now,
        duration_seconds=3600,
    )
    db_session.add(workout)
    db_session.commit()

    res = client.delete(f"/api/v1/workouts/{workout.id}", headers=auth_headers(user))
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "WORKOUT_FINISHED"


def test_discard_active_workout_calls_deactivate_visibility_and_keeps_partner_shared_session(
    client: TestClient, db_session: Session, make_user, auth_headers, monkeypatch
) -> None:
    user_a = make_user("discard_a")
    user_b = make_user("discard_b")

    shared = SharedSession(id=uuid.uuid4(), user_a_id=user_a.id, user_b_id=user_b.id)
    db_session.add(shared)
    db_session.flush()

    now = datetime.now(UTC)
    workout_a = Workout(
        id=uuid.uuid4(),
        user_id=user_a.id,
        status=WorkoutStatus.active,
        started_at=now,
        shared_session_id=shared.id,
    )
    workout_b = Workout(
        id=uuid.uuid4(),
        user_id=user_b.id,
        status=WorkoutStatus.active,
        started_at=now,
        shared_session_id=shared.id,
    )
    db_session.add_all([workout_a, workout_b])
    db_session.commit()

    deactivated_calls: list[uuid.UUID] = []
    monkeypatch.setattr(
        social_service,
        "deactivate_visibility",
        lambda db, uid: deactivated_calls.append(uid),
    )

    res = client.delete(f"/api/v1/workouts/{workout_a.id}", headers=auth_headers(user_a))
    assert res.status_code == 204
    assert deactivated_calls == [user_a.id]
    assert db_session.get(Workout, workout_a.id) is None

    # Partner workout and shared session remain intact
    db_session.refresh(workout_b)
    assert workout_b.shared_session_id == shared.id
    assert db_session.get(SharedSession, shared.id) is not None

    # User A can immediately start a new workout
    restart = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user_a),
    )
    assert restart.status_code == 201
