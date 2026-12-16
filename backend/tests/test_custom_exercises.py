from uuid import UUID

import pytest
from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.db.base import Exercise
from app.db.seed import seed_exercises

URL = "/api/v1/exercises"


def create(client, name="Remo en anilla", group=2):
    return client.post(URL, json={"name": name, "muscle_group_id": group})


def routine(client, exercise_id):
    item = {"exercise_id": exercise_id, "sets": 3, "reps": 10, "rest_seconds": 60}
    return client.post("/api/v1/routines", json={"name": "Mía", "exercises": [item]})


def finish(client, workout, exercise_id):
    sets = [{"set_number": 1, "weight_kg": 20, "reps": 10, "completed": True}]
    return client.post(
        f"/api/v1/workouts/{workout['id']}/finish",
        json={
            "finished_at": workout["started_at"],
            "exercises": [
                {"exercise_id": exercise_id, "position": 0, "rest_seconds": 60, "sets": sets}
            ],
        },
    )


def train_together(alice, bob, exercise_id):
    routine_id = routine(alice, exercise_id).json()["id"]
    alice.post("/api/v1/workouts", json={"routine_id": routine_id})
    invite = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    accepted = bob.post(f"/api/v1/social/invites/{invite['id']}/accept", json={})
    return accepted.json()["workout"]


def test_create_is_private_and_listed_first(auth_client):
    with SessionLocal.begin() as db:
        seed_exercises(db)
    alice, bob = auth_client(), auth_client()
    response = create(alice, "  Remo   en anilla ")
    assert response.status_code == 201
    mine = response.json()
    assert mine["name"] == "Remo en anilla"
    assert mine["muscle_group"] == {"id": 2, "name": "Espalda"}
    assert mine["is_custom"] is True

    listed = alice.get(URL).json()["items"]
    assert listed[0]["id"] == mine["id"]
    assert listed[1]["is_custom"] is False
    assert alice.get(f"{URL}/{mine['id']}").status_code == 200

    assert bob.get(URL, params={"q": "remo en anilla"}).json()["total"] == 0
    assert bob.get(f"{URL}/{mine['id']}").status_code == 404
    assert bob.get(f"/api/v1/progress/exercises/{mine['id']}").status_code == 404
    assert routine(bob, mine["id"]).status_code == 422
    assert routine(alice, mine["id"]).status_code == 201


def test_names_are_unique_per_user_and_catalog(auth_client):
    with SessionLocal.begin() as db:
        seed_exercises(db)
    alice, bob = auth_client(), auth_client()
    assert create(alice, "Jalón raro").status_code == 201
    assert create(bob, "Jalón raro").status_code == 201
    for name in ("jalon RARO", "press banca con barra"):
        response = create(alice, name)
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "EXERCISE_NAME_TAKEN"
        assert response.json()["error"]["field"] == "name"


@pytest.mark.parametrize(("name", "group"), [("   ", 1), ("a", 1), ("a" * 81, 1), ("Válido", 99)])
def test_rejects_invalid_data(auth_client, name, group):
    assert create(auth_client(), name, group).status_code == 422


@pytest.mark.parametrize(
    ("equipment", "is_bodyweight"),
    [("polea", False), ("peso corporal", True), ("anillas", True), (None, False)],
)
def test_saves_equipment(auth_client, equipment, is_bodyweight):
    alice = auth_client()
    body = {"name": "Remo raro", "muscle_group_id": 2, "equipment": equipment}
    created = alice.post(URL, json=body)
    assert created.status_code == 201
    saved = alice.get(f"{URL}/{created.json()['id']}").json()
    assert saved["equipment"] == equipment
    assert saved["is_bodyweight"] is is_bodyweight


def test_rejects_unknown_equipment(auth_client):
    body = {"name": "Remo raro", "muscle_group_id": 2, "equipment": "cohete"}
    assert auth_client().post(URL, json=body).status_code == 422


def test_create_requires_auth(client):
    assert create(client).status_code == 401


def test_seed_does_not_touch_custom_exercises(auth_client):
    mine = create(auth_client(), "Press banca con barra", 9).json()
    with SessionLocal.begin() as db:
        seed_exercises(db)
        seed_exercises(db)
    with SessionLocal() as db:
        assert db.get(Exercise, mine["id"]).muscle_group_id == 9


def test_partner_can_do_it_without_getting_it(auth_client):
    alice, bob, carol = auth_client(), auth_client(), auth_client()
    exercise_id = create(alice).json()["id"]
    workout = train_together(alice, bob, exercise_id)
    assert workout["exercises"][0]["exercise"]["name"] == "Remo en anilla"
    assert finish(bob, workout, exercise_id).status_code == 200

    assert bob.get(URL).json()["total"] == 0
    assert routine(bob, exercise_id).status_code == 422
    detail = bob.get(f"/api/v1/history/{workout['id']}").json()
    assert detail["exercises"][0]["exercise"]["name"] == "Remo en anilla"
    progress = bob.get(f"/api/v1/progress/exercises/{exercise_id}")
    assert progress.status_code == 200

    other = carol.post("/api/v1/workouts", json={}).json()
    assert finish(carol, other, exercise_id).status_code == 422


def test_deleting_the_account_keeps_the_partner_history(auth_client):
    alice, bob = auth_client(), auth_client()
    used = create(alice).json()["id"]
    unused = create(alice, "Nunca usado").json()["id"]
    workout = train_together(alice, bob, used)
    assert finish(bob, workout, used).status_code == 200

    deleted = alice.request("DELETE", "/api/v1/users/me", json={"password": "Sentadilla123"})
    assert deleted.status_code == 204
    detail = bob.get(f"/api/v1/history/{workout['id']}").json()
    assert detail["exercises"][0]["exercise"]["name"] == "Remo en anilla"
    assert bob.get(URL).json()["total"] == 0
    with SessionLocal() as db:
        assert db.get(Exercise, unused) is None
        assert db.get(Exercise, used).user_id is None


def test_deleting_the_account_removes_own_exercises(auth_client):
    alice = auth_client()
    exercise_id = create(alice).json()["id"]
    routine_id = routine(alice, exercise_id).json()["id"]
    assert UUID(routine_id)
    workout = alice.post("/api/v1/workouts", json={"routine_id": routine_id}).json()
    assert finish(alice, workout, exercise_id).status_code == 200
    deleted = alice.request("DELETE", "/api/v1/users/me", json={"password": "Sentadilla123"})
    assert deleted.status_code == 204
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Exercise)) == 0
