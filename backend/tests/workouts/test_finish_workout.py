import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import SessionLocal
from app.db.models.exercise import Exercise
from app.db.models.shared_session import SharedSession
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_exercise import WorkoutExercise
from app.db.models.workout_set import WorkoutSet
from app.utils import social_service


def test_finish_workout_requires_auth(client: TestClient) -> None:
    res = client.post(
        f"/api/v1/workouts/{uuid.uuid4()}/finish",
        json={"finished_at": datetime.now(UTC).isoformat(), "exercises": []},
    )
    assert res.status_code == 401


def test_finish_workout_not_found_or_not_owned(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    owner = make_user("finish_owner")
    other = make_user("finish_other")
    workout = Workout(
        id=uuid.uuid4(),
        user_id=owner.id,
        status=WorkoutStatus.active,
        started_at=datetime.now(UTC) - timedelta(minutes=30),
    )
    db_session.add(workout)
    db_session.commit()

    payload = {"finished_at": datetime.now(UTC).isoformat(), "exercises": []}
    res_missing = client.post(
        f"/api/v1/workouts/{uuid.uuid4()}/finish",
        json=payload,
        headers=auth_headers(other),
    )
    assert res_missing.status_code == 404
    assert res_missing.json()["error"]["code"] == "WORKOUT_NOT_FOUND"

    res_other = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json=payload,
        headers=auth_headers(other),
    )
    assert res_other.status_code == 404
    assert res_other.json()["error"]["code"] == "WORKOUT_NOT_FOUND"


def test_finish_workout_saves_completed_sets_discards_empty_and_is_idempotent(
    client: TestClient, db_session: Session, make_user, auth_headers, monkeypatch
) -> None:
    user = make_user("carlos_finish")
    squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
    pullup = Exercise(name="Dominadas", muscle_group_id=2, equipment="peso corporal", is_bodyweight=True)
    plank = Exercise(name="Plancha", muscle_group_id=10, equipment="peso corporal", is_bodyweight=True)
    db_session.add_all([squat, pullup, plank])
    db_session.flush()

    started_at = datetime.now(UTC) - timedelta(seconds=3720)
    finished_at = started_at + timedelta(seconds=3720)
    workout = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        routine_name="Pierna A",
        status=WorkoutStatus.active,
        started_at=started_at,
    )
    db_session.add(workout)
    db_session.commit()

    deactivated_calls: list[uuid.UUID] = []
    monkeypatch.setattr(
        social_service,
        "detach_workout",
        lambda db, uid: deactivated_calls.append(uid),
    )

    payload = {
        "finished_at": finished_at.isoformat(),
        "exercises": [
            {
                "exercise_id": squat.id,
                "position": 0,
                "rest_seconds": 120,
                "sets": [
                    {"set_number": 1, "weight_kg": 100.0, "reps": 8, "completed": True},
                    {"set_number": 2, "weight_kg": 100.0, "reps": 6, "completed": False},
                ],
            },
            {
                "exercise_id": pullup.id,
                "position": 1,
                "rest_seconds": 90,
                "sets": [
                    {"set_number": 1, "weight_kg": 0.0, "reps": 10, "completed": True},
                ],
            },
            {
                "exercise_id": plank.id,
                "position": 2,
                "rest_seconds": 60,
                "sets": [
                    {"set_number": 1, "weight_kg": None, "reps": None, "completed": False},
                ],
            },
        ],
    }

    res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json=payload,
        headers=auth_headers(user),
    )
    assert res.status_code == 200
    expected_summary = {
        "id": str(workout.id),
        "duration_seconds": 3720,
        "exercise_count": 2,
        "completed_sets": 2,
        "total_volume_kg": 800.0,
        "is_shared": False,
        "records": [],
    }
    assert res.json() == expected_summary
    assert deactivated_calls == [user.id]

    saved_workout = db_session.get(Workout, workout.id)
    assert saved_workout is not None
    assert saved_workout.status == WorkoutStatus.finished
    assert saved_workout.duration_seconds == 3720
    assert db_session.scalar(
        select(func.count(WorkoutExercise.id)).where(WorkoutExercise.workout_id == workout.id)
    ) == 2
    assert db_session.scalar(
        select(func.count(WorkoutSet.id))
        .join(WorkoutExercise, WorkoutExercise.id == WorkoutSet.workout_exercise_id)
        .where(WorkoutExercise.workout_id == workout.id)
    ) == 2

    # Retry with the same payload (idempotent, even without repeating side effects)
    retry = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json=payload,
        headers=auth_headers(user),
    )
    assert retry.status_code == 200
    assert retry.json() == expected_summary
    assert deactivated_calls == [user.id]


def test_finish_shared_workout_keeps_shared_session(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user_a = make_user("shared_a")
    user_b = make_user("shared_b")
    bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
    db_session.add(bench)
    db_session.flush()

    shared = SharedSession(id=uuid.uuid4(), user_a_id=user_a.id, user_b_id=user_b.id)
    db_session.add(shared)
    db_session.flush()

    started_at = datetime.now(UTC) - timedelta(minutes=45)
    workout_a = Workout(
        id=uuid.uuid4(),
        user_id=user_a.id,
        status=WorkoutStatus.active,
        started_at=started_at,
        shared_session_id=shared.id,
    )
    db_session.add(workout_a)
    db_session.commit()

    res = client.post(
        f"/api/v1/workouts/{workout_a.id}/finish",
        json={
            "finished_at": (started_at + timedelta(minutes=45)).isoformat(),
            "exercises": [
                {
                    "exercise_id": bench.id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 60.0, "reps": 10, "completed": True}],
                }
            ],
        },
        headers=auth_headers(user_a),
    )
    assert res.status_code == 200
    assert res.json()["is_shared"] is True
    db_session.refresh(workout_a)
    assert workout_a.shared_session_id == shared.id


def test_finish_workout_validation_errors(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_finish_val")
    squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
    db_session.add(squat)
    db_session.flush()

    started_at = datetime.now(UTC) - timedelta(minutes=20)
    workout = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        status=WorkoutStatus.active,
        started_at=started_at,
    )
    db_session.add(workout)
    db_session.commit()
    headers = auth_headers(user)

    # No completed sets -> 422 WORKOUT_EMPTY
    empty_res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": squat.id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": False}],
                }
            ],
        },
        headers=headers,
    )
    assert empty_res.status_code == 422
    assert empty_res.json()["error"]["code"] == "WORKOUT_EMPTY"

    # finished_at before started_at -> 422
    before_res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json={
            "finished_at": (started_at - timedelta(seconds=10)).isoformat(),
            "exercises": [
                {
                    "exercise_id": squat.id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": True}],
                }
            ],
        },
        headers=headers,
    )
    assert before_res.status_code == 422
    assert before_res.json()["error"]["code"] == "INVALID_FINISHED_AT"

    # finished_at > 5 min in the future -> 422
    future_res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json={
            "finished_at": (datetime.now(UTC) + timedelta(minutes=10)).isoformat(),
            "exercises": [
                {
                    "exercise_id": squat.id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": True}],
                }
            ],
        },
        headers=headers,
    )
    assert future_res.status_code == 422
    assert future_res.json()["error"]["code"] == "INVALID_FINISHED_AT"

    # Unknown exercise_id -> 422 EXERCISE_NOT_FOUND
    unknown_ex_res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": 999999,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 8, "completed": True}],
                }
            ],
        },
        headers=headers,
    )
    assert unknown_ex_res.status_code == 422
    assert unknown_ex_res.json()["error"]["code"] == "EXERCISE_NOT_FOUND"

    # Invalid completed set (reps=0) -> 422
    bad_set_res = client.post(
        f"/api/v1/workouts/{workout.id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": squat.id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 80.0, "reps": 0, "completed": True}],
                }
            ],
        },
        headers=headers,
    )
    assert bad_set_res.status_code == 422


def test_finish_reports_new_personal_records(auth_client) -> None:
    client = auth_client(username="pr_lifter")
    with SessionLocal.begin() as db:
        press = Exercise(name="Prensa récord", muscle_group_id=6, equipment="máquina", is_bodyweight=False)
        db.add(press)
        db.flush()
        press_id = press.id

    def finish(sets: list[tuple[float, int]]) -> dict:
        workout_id = client.post("/api/v1/workouts", json={"routine_id": None}).json()["id"]
        res = client.post(
            f"/api/v1/workouts/{workout_id}/finish",
            json={
                "finished_at": datetime.now(UTC).isoformat(),
                "exercises": [
                    {
                        "exercise_id": press_id,
                        "position": 0,
                        "sets": [
                            {"set_number": i + 1, "weight_kg": w, "reps": r, "completed": True}
                            for i, (w, r) in enumerate(sets)
                        ],
                    }
                ],
            },
        )
        assert res.status_code == 200, res.json()
        return res.json()

    assert finish([(80, 10), (85, 8)])["records"] == []
    assert finish([(85, 8), (90, 8)])["records"] == [
        {"exercise_id": press_id, "exercise_name": "Prensa récord", "weight_kg": 90.0, "reps": 8}
    ]
    assert finish([(90, 6)])["records"] == []
    assert finish([(90, 10)])["records"][0]["reps"] == 10


@pytest.mark.parametrize(
    "sets",
    [
        [{"set_number": 1, "weight_kg": None, "reps": 8, "completed": True}],
        [{"set_number": 1, "weight_kg": 80, "reps": None, "completed": True}],
        [{"set_number": 1, "weight_kg": -1, "reps": 8, "completed": True}],
        [
            {"set_number": 1, "weight_kg": 80, "reps": 8, "completed": True},
            {"set_number": 1, "weight_kg": 80, "reps": 7, "completed": True},
        ],
    ],
    ids=["no-weight", "no-reps", "negative-weight", "repeated-number"],
)
def test_invalid_sets_leave_the_workout_active(auth_client, sets) -> None:
    client = auth_client()
    with SessionLocal.begin() as db:
        exercise = Exercise(name="Press inválido", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        db.add(exercise)
        db.flush()
        exercise_id = exercise.id
    workout_id = client.post("/api/v1/workouts", json={"routine_id": None}).json()["id"]

    res = client.post(
        f"/api/v1/workouts/{workout_id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [{"exercise_id": exercise_id, "position": 0, "sets": sets}],
        },
    )
    assert res.status_code == 422
    assert client.get("/api/v1/workouts/active").json()["id"] == workout_id


def test_records_ignore_other_users_and_bodyweight_sets(auth_client) -> None:
    strong, novice = auth_client(), auth_client()
    with SessionLocal.begin() as db:
        exercise = Exercise(name="Dominadas récord", muscle_group_id=2, equipment="peso corporal", is_bodyweight=True)
        db.add(exercise)
        db.flush()
        exercise_id = exercise.id

    def records(client, weight: float, reps: int) -> list[dict]:
        workout_id = client.post("/api/v1/workouts", json={"routine_id": None}).json()["id"]
        res = client.post(
            f"/api/v1/workouts/{workout_id}/finish",
            json={
                "finished_at": datetime.now(UTC).isoformat(),
                "exercises": [
                    {
                        "exercise_id": exercise_id,
                        "position": 0,
                        "sets": [{"set_number": 1, "weight_kg": weight, "reps": reps, "completed": True}],
                    }
                ],
            },
        )
        assert res.status_code == 200
        return res.json()["records"]

    assert records(strong, 50, 10) == []
    assert records(novice, 0, 8) == []
    assert records(novice, 0, 12) == []
    assert [(r["weight_kg"], r["reps"]) for r in records(novice, 5, 5)] == [(5.0, 5)]
