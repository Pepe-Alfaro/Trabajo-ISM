import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.models.exercise import Exercise
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_exercise import WorkoutExercise
from app.db.models.workout_set import WorkoutSet


def test_previous_sets_requires_auth(client: TestClient) -> None:
    res = client.get("/api/v1/workouts/previous?exercise_ids=1,2")
    assert res.status_code == 401


def test_previous_sets_returns_latest_finished_and_ignores_active_or_other_users(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_prev")
    other = make_user("other_prev")

    bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
    row = Exercise(name="Remo con barra", muscle_group_id=2, equipment="barra", is_bodyweight=False)
    curl = Exercise(name="Curl bíceps", muscle_group_id=4, equipment="mancuerna", is_bodyweight=False)
    db_session.add_all([bench, row, curl])
    db_session.flush()

    now = datetime.now(UTC)

    # Older finished workout for user
    old_w = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        status=WorkoutStatus.finished,
        started_at=now - timedelta(days=10, hours=1),
        finished_at=now - timedelta(days=10),
        duration_seconds=3600,
    )
    db_session.add(old_w)
    db_session.flush()
    old_we = WorkoutExercise(id=uuid.uuid4(), workout_id=old_w.id, exercise_id=bench.id, position=0)
    db_session.add(old_we)
    db_session.flush()
    db_session.add(
        WorkoutSet(
            id=uuid.uuid4(),
            workout_exercise_id=old_we.id,
            set_number=1,
            weight_kg=Decimal("70.00"),
            reps=10,
            completed=True,
        )
    )

    # Most recent finished workout for user
    recent_w = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        status=WorkoutStatus.finished,
        started_at=now - timedelta(days=2, hours=1),
        finished_at=now - timedelta(days=2),
        duration_seconds=3600,
    )
    db_session.add(recent_w)
    db_session.flush()
    recent_we = WorkoutExercise(id=uuid.uuid4(), workout_id=recent_w.id, exercise_id=bench.id, position=0)
    db_session.add(recent_we)
    db_session.flush()
    db_session.add_all(
        [
            WorkoutSet(
                id=uuid.uuid4(),
                workout_exercise_id=recent_we.id,
                set_number=1,
                weight_kg=Decimal("80.00"),
                reps=8,
                completed=True,
            ),
            WorkoutSet(
                id=uuid.uuid4(),
                workout_exercise_id=recent_we.id,
                set_number=2,
                weight_kg=Decimal("80.00"),
                reps=7,
                completed=True,
            ),
            WorkoutSet(
                id=uuid.uuid4(),
                workout_exercise_id=recent_we.id,
                set_number=3,
                weight_kg=Decimal("80.00"),
                reps=5,
                completed=False,
            ),
        ]
    )

    # Active workout for user (must be ignored)
    active_w = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        status=WorkoutStatus.active,
        started_at=now - timedelta(minutes=15),
    )
    db_session.add(active_w)
    db_session.flush()
    active_we = WorkoutExercise(id=uuid.uuid4(), workout_id=active_w.id, exercise_id=row.id, position=0)
    db_session.add(active_we)
    db_session.flush()
    db_session.add(
        WorkoutSet(
            id=uuid.uuid4(),
            workout_exercise_id=active_we.id,
            set_number=1,
            weight_kg=Decimal("90.00"),
            reps=8,
            completed=True,
        )
    )

    # Finished workout for another user (must be ignored)
    other_w = Workout(
        id=uuid.uuid4(),
        user_id=other.id,
        status=WorkoutStatus.finished,
        started_at=now - timedelta(days=1, hours=1),
        finished_at=now - timedelta(days=1),
        duration_seconds=3600,
    )
    db_session.add(other_w)
    db_session.flush()
    other_we = WorkoutExercise(id=uuid.uuid4(), workout_id=other_w.id, exercise_id=curl.id, position=0)
    db_session.add(other_we)
    db_session.flush()
    db_session.add(
        WorkoutSet(
            id=uuid.uuid4(),
            workout_exercise_id=other_we.id,
            set_number=1,
            weight_kg=Decimal("15.00"),
            reps=12,
            completed=True,
        )
    )
    db_session.commit()

    res = client.get(
        f"/api/v1/workouts/previous?exercise_ids={bench.id},{row.id},{curl.id},{bench.id}",
        headers=auth_headers(user),
    )
    assert res.status_code == 200
    assert res.json() == {
        str(bench.id): [
            {"set_number": 1, "weight_kg": 80.0, "reps": 8},
            {"set_number": 2, "weight_kg": 80.0, "reps": 7},
        ],
        str(row.id): [],
        str(curl.id): [],
    }


def test_previous_sets_fill_gaps_from_older_workouts_and_skip_drop_sets(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_prev_drop")
    pulldown = Exercise(name="Jalón al pecho", muscle_group_id=2, equipment="polea", is_bodyweight=False)
    db_session.add(pulldown)
    db_session.flush()
    now = datetime.now(UTC)

    def finished(days_ago: int, sets: list[tuple[int, str, int, bool]]) -> None:
        workout = Workout(
            id=uuid.uuid4(),
            user_id=user.id,
            status=WorkoutStatus.finished,
            started_at=now - timedelta(days=days_ago, hours=1),
            finished_at=now - timedelta(days=days_ago),
            duration_seconds=3600,
        )
        db_session.add(workout)
        db_session.flush()
        we = WorkoutExercise(id=uuid.uuid4(), workout_id=workout.id, exercise_id=pulldown.id, position=0)
        db_session.add(we)
        db_session.flush()
        for number, weight, reps, is_drop in sets:
            db_session.add(
                WorkoutSet(
                    id=uuid.uuid4(),
                    workout_exercise_id=we.id,
                    set_number=number,
                    weight_kg=Decimal(weight),
                    reps=reps,
                    completed=True,
                    is_drop=is_drop,
                )
            )
        db_session.flush()

    finished(7, [(1, "40", 10, False), (2, "40", 10, False), (3, "40", 9, False)])
    finished(1, [(1, "40", 10, False), (2, "45", 4, False), (3, "35", 6, True)])

    res = client.get(
        f"/api/v1/workouts/previous?exercise_ids={pulldown.id}", headers=auth_headers(user)
    )
    assert res.status_code == 200
    assert res.json() == {
        str(pulldown.id): [
            {"set_number": 1, "weight_kg": 40.0, "reps": 10},
            {"set_number": 2, "weight_kg": 45.0, "reps": 4},
            {"set_number": 3, "weight_kg": 40.0, "reps": 9},
        ]
    }


def test_previous_sets_empty_query_returns_empty_dict(
    client: TestClient, make_user, auth_headers
) -> None:
    user = make_user("carlos_prev_empty")
    res = client.get("/api/v1/workouts/previous?exercise_ids=", headers=auth_headers(user))
    assert res.status_code == 200
    assert res.json() == {}


def test_previous_sets_validation_errors(client: TestClient, make_user, auth_headers) -> None:
    user = make_user("carlos_prev_val")
    headers = auth_headers(user)

    assert client.get("/api/v1/workouts/previous", headers=headers).status_code == 422
    assert client.get("/api/v1/workouts/previous?exercise_ids=abc", headers=headers).status_code == 422
    assert client.get("/api/v1/workouts/previous?exercise_ids=0", headers=headers).status_code == 422
    assert client.get("/api/v1/workouts/previous?exercise_ids=1,,2", headers=headers).status_code == 422

    too_many = ",".join(str(i) for i in range(1, 52))
    assert (
        client.get(f"/api/v1/workouts/previous?exercise_ids={too_many}", headers=headers).status_code
        == 422
    )
