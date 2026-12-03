from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from app.core.db import SessionLocal
from app.core.errors import AppError
from app.db.base import Exercise, Workout, WorkoutStatus
from app.utils.routines import get_routine_for_workout


def create_sample_exercises() -> list[int]:
    with SessionLocal.begin() as db:
        ex1 = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
        ex2 = Exercise(name="Hip thrust", muscle_group_id=8, equipment="barra", is_bodyweight=False)
        ex3 = Exercise(name="Prensa", muscle_group_id=6, equipment="máquina", is_bodyweight=False)
        db.add_all([ex1, ex2, ex3])
        db.flush()
        return [ex1.id, ex2.id, ex3.id]


def test_create_and_list_routines(auth_client):
    ex_ids = create_sample_exercises()
    authed = auth_client()

    # Create routine with defaults and whitespace around name
    res = authed.post(
        "/api/v1/routines",
        json={
            "name": "  Pierna A  ",
            "exercises": [
                {"exercise_id": ex_ids[0], "sets": 4, "reps": 8, "rest_seconds": 120},
                {"exercise_id": ex_ids[1]},
                {"exercise_id": ex_ids[2]},
            ],
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["name"] == "Pierna A"
    assert [e["position"] for e in created["exercises"]] == [0, 1, 2]
    assert created["exercises"][1]["sets"] == 3
    assert created["exercises"][1]["reps"] == 10
    assert created["exercises"][1]["rest_seconds"] == 90
    assert created["exercises"][0]["exercise"]["muscle_group"] == {"id": 6, "name": "Cuádriceps"}

    # List routines returns deduplicated muscle groups and exercise_count
    listed = authed.get("/api/v1/routines")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["name"] == "Pierna A"
    assert items[0]["exercise_count"] == 3
    assert items[0]["muscle_groups"] == ["Cuádriceps", "Glúteo"]


def test_routine_validation_and_conflicts(auth_client):
    ex_ids = create_sample_exercises()
    a, b = auth_client(), auth_client()

    # Empty exercises -> 422 ROUTINE_EMPTY
    empty = a.post("/api/v1/routines", json={"name": "Vacía", "exercises": []})
    assert empty.status_code == 422
    assert empty.json()["error"]["code"] == "ROUTINE_EMPTY"

    # Unknown exercise -> 422 EXERCISE_NOT_FOUND with field
    unknown_ex = a.post(
        "/api/v1/routines",
        json={"name": "Mala", "exercises": [{"exercise_id": 999999}]},
    )
    assert unknown_ex.status_code == 422
    assert unknown_ex.json()["error"]["code"] == "EXERCISE_NOT_FOUND"
    assert unknown_ex.json()["error"]["field"] is not None

    # Invalid name / bounds -> 422
    assert a.post("/api/v1/routines", json={"name": "   ", "exercises": [{"exercise_id": ex_ids[0]}]}).status_code == 422
    assert a.post("/api/v1/routines", json={"name": "x" * 61, "exercises": [{"exercise_id": ex_ids[0]}]}).status_code == 422
    assert a.post("/api/v1/routines", json={"name": "Mal", "exercises": [{"exercise_id": ex_ids[0], "sets": 21}]}).status_code == 422
    assert a.post("/api/v1/routines", json={"name": "Mal", "exercises": [{"exercise_id": ex_ids[0], "reps": 0}]}).status_code == 422
    assert a.post("/api/v1/routines", json={"name": "Mal", "exercises": [{"exercise_id": ex_ids[0], "rest_seconds": 901}]}).status_code == 422

    # Duplicate name (case-insensitive) for same user -> 409 ROUTINE_NAME_TAKEN
    assert a.post("/api/v1/routines", json={"name": "Torso", "exercises": [{"exercise_id": ex_ids[0]}]}).status_code == 201
    dup = a.post("/api/v1/routines", json={"name": "torso", "exercises": [{"exercise_id": ex_ids[0]}]})
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "ROUTINE_NAME_TAKEN"
    assert dup.json()["error"]["field"] == "name"

    # Different user can reuse the same name
    assert b.post("/api/v1/routines", json={"name": "Torso", "exercises": [{"exercise_id": ex_ids[0]}]}).status_code == 201


def test_get_update_delete_routine_and_ownership(auth_client):
    ex_ids = create_sample_exercises()
    owner, other = auth_client(), auth_client()

    r1 = owner.post(
        "/api/v1/routines",
        json={"name": "Rutina 1", "exercises": [{"exercise_id": ex_ids[0]}, {"exercise_id": ex_ids[1]}]},
    ).json()
    r2 = owner.post(
        "/api/v1/routines",
        json={"name": "Rutina 2", "exercises": [{"exercise_id": ex_ids[2]}]},
    ).json()

    # Other user gets 404 on GET, PUT, DELETE
    assert other.get(f"/api/v1/routines/{r1['id']}").status_code == 404
    assert other.put(f"/api/v1/routines/{r1['id']}", json={"name": "Hack", "exercises": [{"exercise_id": ex_ids[0]}]}).status_code == 404
    assert other.delete(f"/api/v1/routines/{r1['id']}").status_code == 404

    # Cannot rename r1 to r2's name
    conflict = owner.put(
        f"/api/v1/routines/{r1['id']}",
        json={"name": "rutina 2", "exercises": [{"exercise_id": ex_ids[0]}]},
    )
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "ROUTINE_NAME_TAKEN"

    # Update r1 keeping same name and reordering/replacing exercises
    updated = owner.put(
        f"/api/v1/routines/{r1['id']}",
        json={
            "name": "Rutina 1",
            "exercises": [
                {"exercise_id": ex_ids[2], "sets": 5, "reps": 5, "rest_seconds": 180},
                {"exercise_id": ex_ids[0], "sets": 3, "reps": 12, "rest_seconds": 60},
            ],
        },
    )
    assert updated.status_code == 200
    body = updated.json()
    assert [e["exercise"]["id"] for e in body["exercises"]] == [ex_ids[2], ex_ids[0]]
    assert [e["position"] for e in body["exercises"]] == [0, 1]

    # Attach a finished workout to r1, then delete r1: workout must remain
    with SessionLocal.begin() as db:
        workout = Workout(
            user_id=owner.user.id,
            routine_id=r1["id"],
            routine_name="Rutina 1",
            status=WorkoutStatus.finished,
            started_at=datetime.now(UTC) - timedelta(hours=1),
            finished_at=datetime.now(UTC),
            duration_seconds=3600,
        )
        db.add(workout)
        db.flush()
        workout_id = workout.id

    assert owner.delete(f"/api/v1/routines/{r1['id']}").status_code == 204
    assert owner.get(f"/api/v1/routines/{r1['id']}").status_code == 404

    with SessionLocal() as db:
        preserved = db.get(Workout, workout_id)
        assert preserved is not None
        assert preserved.routine_id is None
        assert preserved.routine_name == "Rutina 1"


def test_get_routine_for_workout_contract(auth_client):
    ex_ids = create_sample_exercises()
    owner, other = auth_client(), auth_client()

    routine = owner.post(
        "/api/v1/routines",
        json={
            "name": "Pierna",
            "exercises": [{"exercise_id": ex_ids[0], "sets": 4, "reps": 6, "rest_seconds": 150}],
        },
    ).json()

    with SessionLocal() as db:
        config = get_routine_for_workout(db, owner.user.id, routine["id"])
        assert config.name == "Pierna"
        assert len(config.exercises) == 1
        assert config.exercises[0].exercise_id == ex_ids[0]
        assert config.exercises[0].sets == 4
        assert config.exercises[0].reps == 6
        assert config.exercises[0].rest_seconds == 150

        with pytest.raises(AppError) as exc_info:
            get_routine_for_workout(db, other.user.id, routine["id"])
        assert exc_info.value.status == 404

        with pytest.raises(AppError):
            get_routine_for_workout(db, owner.user.id, uuid4())


def test_routines_require_auth(client):
    assert client.get("/api/v1/routines").status_code == 401
    assert client.post("/api/v1/routines", json={}).status_code == 401
