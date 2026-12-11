import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.models.exercise import Exercise
from app.db.models.routine import Routine
from app.db.models.routine_exercise import RoutineExercise
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_exercise import WorkoutExercise
from app.db.models.workout_set import WorkoutSet
from app.utils import workouts_service


def test_start_workout_requires_auth(client: TestClient) -> None:
    res = client.post("/api/v1/workouts", json={"routine_id": None})
    assert res.status_code == 401


def test_start_empty_workout_from_scratch(client: TestClient, make_user, auth_headers) -> None:
    user = make_user("carlos_free")
    res = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user),
    )
    assert res.status_code == 201
    data = res.json()
    assert uuid.UUID(data["id"])
    assert data["routine_id"] is None
    assert data["routine_name"] is None
    assert data["exercises"] == []
    assert "started_at" in data


def test_start_workout_from_routine_includes_previous_sets(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_routine")

    squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
    calf = Exercise(name="Gemelo de pie", muscle_group_id=9, equipment="máquina", is_bodyweight=False)
    db_session.add_all([squat, calf])
    db_session.flush()

    routine = Routine(id=uuid.uuid4(), user_id=user.id, name="Pierna A")
    db_session.add(routine)
    db_session.flush()

    db_session.add_all(
        [
            RoutineExercise(
                id=uuid.uuid4(),
                routine_id=routine.id,
                exercise_id=squat.id,
                position=0,
                sets=4,
                reps=8,
                rest_seconds=120,
            ),
            RoutineExercise(
                id=uuid.uuid4(),
                routine_id=routine.id,
                exercise_id=calf.id,
                position=1,
                sets=3,
                reps=15,
                rest_seconds=60,
            ),
        ]
    )

    # Entrenamiento antiguo (debe ser ignorado en favor del más reciente)
    now = datetime.now(UTC)
    old_w = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        routine_id=routine.id,
        routine_name="Pierna A",
        status=WorkoutStatus.finished,
        started_at=now - timedelta(days=7, hours=1),
        finished_at=now - timedelta(days=7),
        duration_seconds=3600,
    )
    db_session.add(old_w)
    db_session.flush()
    old_we = WorkoutExercise(
        id=uuid.uuid4(), workout_id=old_w.id, exercise_id=squat.id, position=0, rest_seconds=120
    )
    db_session.add(old_we)
    db_session.flush()
    db_session.add(
        WorkoutSet(
            id=uuid.uuid4(),
            workout_exercise_id=old_we.id,
            set_number=1,
            weight_kg=Decimal("90.00"),
            reps=8,
            completed=True,
        )
    )

    # Entrenamiento más reciente terminado
    recent_w = Workout(
        id=uuid.uuid4(),
        user_id=user.id,
        routine_id=routine.id,
        routine_name="Pierna A",
        status=WorkoutStatus.finished,
        started_at=now - timedelta(days=2, hours=1),
        finished_at=now - timedelta(days=2),
        duration_seconds=3600,
    )
    db_session.add(recent_w)
    db_session.flush()
    recent_we = WorkoutExercise(
        id=uuid.uuid4(), workout_id=recent_w.id, exercise_id=squat.id, position=0, rest_seconds=120
    )
    db_session.add(recent_we)
    db_session.flush()
    db_session.add_all(
        [
            WorkoutSet(
                id=uuid.uuid4(),
                workout_exercise_id=recent_we.id,
                set_number=1,
                weight_kg=Decimal("100.00"),
                reps=8,
                completed=True,
            ),
            WorkoutSet(
                id=uuid.uuid4(),
                workout_exercise_id=recent_we.id,
                set_number=2,
                weight_kg=Decimal("100.00"),
                reps=6,
                completed=False,
            ),
        ]
    )
    db_session.commit()

    res = client.post(
        "/api/v1/workouts",
        json={"routine_id": str(routine.id)},
        headers=auth_headers(user),
    )
    assert res.status_code == 201
    data = res.json()
    assert data["routine_id"] == str(routine.id)
    assert data["routine_name"] == "Pierna A"
    assert len(data["exercises"]) == 2

    first = data["exercises"][0]
    assert first["exercise"] == {
        "id": squat.id,
        "name": "Sentadilla",
        "muscle_group": {"id": 6, "name": "Cuádriceps"},
        "is_bodyweight": False,
        "equipment": "barra",
    }
    assert first["position"] == 0
    assert first["target_sets"] == 4
    assert first["target_reps"] == 8
    assert first["rest_seconds"] == 120
    assert first["previous"] == [{"set_number": 1, "weight_kg": 100.0, "reps": 8}]

    second = data["exercises"][1]
    assert second["exercise"]["name"] == "Gemelo de pie"
    assert second["previous"] == []


def test_start_workout_from_routine_without_exercises(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    user = make_user("carlos_empty_routine")
    routine = Routine(id=uuid.uuid4(), user_id=user.id, name="Rutina vacía")
    db_session.add(routine)
    db_session.commit()

    res = client.post(
        "/api/v1/workouts",
        json={"routine_id": str(routine.id)},
        headers=auth_headers(user),
    )
    assert res.status_code == 201
    data = res.json()
    assert data["routine_name"] == "Rutina vacía"
    assert data["exercises"] == []


def test_start_workout_routine_not_found_or_not_owned(
    client: TestClient, db_session: Session, make_user, auth_headers
) -> None:
    owner = make_user("owner")
    other = make_user("other")
    routine = Routine(id=uuid.uuid4(), user_id=owner.id, name="Privada")
    db_session.add(routine)
    db_session.commit()

    res_missing = client.post(
        "/api/v1/workouts",
        json={"routine_id": str(uuid.uuid4())},
        headers=auth_headers(other),
    )
    assert res_missing.status_code == 404
    assert res_missing.json()["error"]["code"] == "ROUTINE_NOT_FOUND"

    res_other = client.post(
        "/api/v1/workouts",
        json={"routine_id": str(routine.id)},
        headers=auth_headers(other),
    )
    assert res_other.status_code == 404
    assert res_other.json()["error"]["code"] == "ROUTINE_NOT_FOUND"


def test_start_workout_conflict_when_active_exists(
    client: TestClient, make_user, auth_headers
) -> None:
    user = make_user("carlos_conflict")
    first = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user),
    )
    assert first.status_code == 201
    active_id = first.json()["id"]

    second = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user),
    )
    assert second.status_code == 409
    detail = second.json()["detail"]
    assert detail["code"] == "ACTIVE_WORKOUT_EXISTS"
    assert detail["active_workout_id"] == active_id


def test_start_workout_conflict_on_concurrent_start(
    client: TestClient, make_user, auth_headers, monkeypatch
) -> None:
    user = make_user("carlos_race")
    first = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user),
    )
    assert first.status_code == 201

    get_active = workouts_service._get_active
    calls: list[uuid.UUID] = []

    def miss_first_check(db, user_id):
        calls.append(user_id)
        return None if len(calls) == 1 else get_active(db, user_id)

    monkeypatch.setattr(workouts_service, "_get_active", miss_first_check)
    second = client.post(
        "/api/v1/workouts",
        json={"routine_id": None},
        headers=auth_headers(user),
    )
    assert second.status_code == 409
    detail = second.json()["detail"]
    assert detail["code"] == "ACTIVE_WORKOUT_EXISTS"
    assert detail["active_workout_id"] == first.json()["id"]
