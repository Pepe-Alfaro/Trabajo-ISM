from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.core.db import SessionLocal
from app.db.base import Exercise, Workout, WorkoutExercise, WorkoutSet, WorkoutStatus


def test_progress_empty_and_grouping(auth_client):
    authed = auth_client()
    other = auth_client()

    # Empty state
    empty = authed.get("/api/v1/progress/exercises")
    assert empty.status_code == 200
    assert empty.json() == []

    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        pullup = Exercise(name="Dominadas", muscle_group_id=2, equipment="peso corporal", is_bodyweight=True)
        squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
        db.add_all([bench, pullup, squat])
        db.flush()

        t1 = datetime(2026, 11, 1, 18, 0, tzinfo=UTC)
        t2 = datetime(2026, 11, 5, 18, 0, tzinfo=UTC)

        w1 = Workout(user_id=authed.user.id, status=WorkoutStatus.finished, started_at=t1 - timedelta(hours=1), finished_at=t1, duration_seconds=3600)
        w2 = Workout(user_id=authed.user.id, status=WorkoutStatus.finished, started_at=t2 - timedelta(hours=1), finished_at=t2, duration_seconds=3600)
        # Active workout should be ignored
        w_active = Workout(user_id=authed.user.id, status=WorkoutStatus.active, started_at=t2 + timedelta(days=1))
        # Other user's workout should be ignored
        w_other = Workout(user_id=other.user.id, status=WorkoutStatus.finished, started_at=t2, finished_at=t2, duration_seconds=1800)
        db.add_all([w1, w2, w_active, w_other])
        db.flush()

        we1_bench = WorkoutExercise(workout_id=w1.id, exercise_id=bench.id, position=0)
        we2_bench = WorkoutExercise(workout_id=w2.id, exercise_id=bench.id, position=0)
        we2_pull = WorkoutExercise(workout_id=w2.id, exercise_id=pullup.id, position=1)
        we_active_squat = WorkoutExercise(workout_id=w_active.id, exercise_id=squat.id, position=0)
        we_other_squat = WorkoutExercise(workout_id=w_other.id, exercise_id=squat.id, position=0)
        db.add_all([we1_bench, we2_bench, we2_pull, we_active_squat, we_other_squat])
        db.flush()

        db.add_all(
            [
                WorkoutSet(workout_exercise_id=we1_bench.id, set_number=1, weight_kg=Decimal("80.00"), reps=8, completed=True),
                WorkoutSet(workout_exercise_id=we2_bench.id, set_number=1, weight_kg=Decimal("82.50"), reps=6, completed=True),
                WorkoutSet(workout_exercise_id=we2_bench.id, set_number=2, weight_kg=Decimal("85.00"), reps=5, completed=True),
                WorkoutSet(workout_exercise_id=we2_pull.id, set_number=1, weight_kg=Decimal("0.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_active_squat.id, set_number=1, weight_kg=Decimal("120.00"), reps=5, completed=True),
                WorkoutSet(workout_exercise_id=we_other_squat.id, set_number=1, weight_kg=Decimal("120.00"), reps=5, completed=True),
            ]
        )
        bench_id, pullup_id, squat_id = bench.id, pullup.id, squat.id

    grouped = authed.get("/api/v1/progress/exercises")
    assert grouped.status_code == 200
    data = grouped.json()
    assert len(data) == 2
    assert data[0]["muscle_group"] == {"id": 1, "name": "Pecho"}
    assert data[0]["exercises"][0]["id"] == bench_id
    assert data[0]["exercises"][0]["sessions"] == 2
    assert data[1]["muscle_group"] == {"id": 2, "name": "Espalda"}
    assert data[1]["exercises"][0]["id"] == pullup_id
    assert data[1]["exercises"][0]["sessions"] == 1

    # Search filter q
    filtered = authed.get("/api/v1/progress/exercises", params={"q": "dominadas"}).json()
    assert len(filtered) == 1
    assert filtered[0]["exercises"][0]["id"] == pullup_id

    # Exercise detail with multiple sessions
    bench_prog = authed.get(f"/api/v1/progress/exercises/{bench_id}")
    assert bench_prog.status_code == 200
    bp = bench_prog.json()
    assert bp["exercise"] == {"id": bench_id, "name": "Press banca"}
    assert bp["points"] == [
        {
            "workout_id": str(w1.id),
            "date": "2026-11-01",
            "max_weight_kg": 80.0,
            "best_set_weight_kg": 80.0,
            "best_set_reps": 8,
            "estimated_1rm_kg": 101.3,
            "volume_kg": 640.0,
        },
        {
            "workout_id": str(w2.id),
            "date": "2026-11-05",
            "max_weight_kg": 85.0,
            "best_set_weight_kg": 85.0,
            "best_set_reps": 5,
            "estimated_1rm_kg": 99.2,
            "volume_kg": 920.0,
        },
    ]
    assert bp["best_kg"] == 85.0
    assert bp["last_kg"] == 85.0
    assert bp["has_weight_data"] is True

    # Bodyweight exercise (all 0 kg) -> has_weight_data is False
    pull_prog = authed.get(f"/api/v1/progress/exercises/{pullup_id}").json()
    assert len(pull_prog["points"]) == 1
    assert pull_prog["best_kg"] == 0.0
    assert pull_prog["last_kg"] == 0.0
    assert pull_prog["has_weight_data"] is False
    assert pull_prog["points"][0]["estimated_1rm_kg"] == 0.0
    assert pull_prog["points"][0]["best_set_reps"] == 10

    # Exercise never completed by this user -> 200 with points: []
    squat_prog = authed.get(f"/api/v1/progress/exercises/{squat_id}")
    assert squat_prog.status_code == 200
    assert squat_prog.json() == {
        "exercise": {"id": squat_id, "name": "Sentadilla"},
        "points": [],
        "best_kg": None,
        "last_kg": None,
        "has_weight_data": False,
    }

    # Non-existent exercise -> 404
    missing = authed.get("/api/v1/progress/exercises/999999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "EXERCISE_NOT_FOUND"


def test_progress_requires_auth(client):
    assert client.get("/api/v1/progress/exercises").status_code == 401
    assert client.get("/api/v1/progress/exercises/1").status_code == 401


def test_best_set_uses_estimated_one_rep_max_and_skips_uncompleted_sets(auth_client):
    authed = auth_client()
    finished_at = datetime(2026, 11, 1, 18, 0, tzinfo=UTC)
    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        workout = Workout(
            user_id=authed.user.id,
            status=WorkoutStatus.finished,
            started_at=finished_at - timedelta(hours=1),
            finished_at=finished_at,
            duration_seconds=3600,
        )
        db.add_all([bench, workout])
        db.flush()
        entry = WorkoutExercise(workout_id=workout.id, exercise_id=bench.id, position=0)
        db.add(entry)
        db.flush()
        db.add_all(
            [
                WorkoutSet(workout_exercise_id=entry.id, set_number=1, weight_kg=Decimal("100"), reps=1, completed=True),
                WorkoutSet(workout_exercise_id=entry.id, set_number=2, weight_kg=Decimal("90"), reps=9, completed=True),
                WorkoutSet(workout_exercise_id=entry.id, set_number=3, weight_kg=Decimal("150"), reps=5, completed=False),
            ]
        )
        bench_id = bench.id

    progress = authed.get(f"/api/v1/progress/exercises/{bench_id}").json()
    assert len(progress["points"]) == 1
    point = progress["points"][0]
    assert point["max_weight_kg"] == 100.0
    assert (point["best_set_weight_kg"], point["best_set_reps"]) == (90.0, 9)
    assert point["estimated_1rm_kg"] == 117.0
    assert point["volume_kg"] == 910.0
