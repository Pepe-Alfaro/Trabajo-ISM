import json
from collections import Counter

from app.core.db import SessionLocal
from app.db.base import Exercise
from app.db.seed import EXERCISES_FILE, MUSCLE_GROUPS, seed_exercises
from app.utils.exercises import get_exercises_by_ids


def seed_sample_exercises() -> list[int]:
    with SessionLocal.begin() as db:
        exercises = [
            Exercise(
                name="Press banca con barra",
                description="Empuje plano con barra.",
                muscle_group_id=1,
                equipment="barra",
                is_bodyweight=False,
            ),
            Exercise(
                name="Pájaros con mancuernas",
                description="Para deltoides posterior.",
                muscle_group_id=3,
                equipment="mancuerna",
                is_bodyweight=False,
            ),
            Exercise(
                name="Press militar con barra",
                description="Empuje vertical.",
                muscle_group_id=3,
                equipment="barra",
                is_bodyweight=False,
            ),
            Exercise(
                name="Flexiones",
                description="Empuje con peso corporal.",
                muscle_group_id=1,
                equipment="peso corporal",
                is_bodyweight=True,
            ),
        ]
        db.add_all(exercises)
        db.flush()
        return [ex.id for ex in exercises]


def test_seed_catalog_meets_requirements():
    items = json.loads(EXERCISES_FILE.read_text(encoding="utf-8"))
    assert 60 <= len(items) <= 80
    counts = Counter(item["muscle_group"] for item in items)
    for group in MUSCLE_GROUPS:
        assert counts[group] >= 5

    with SessionLocal.begin() as db:
        inserted = seed_exercises(db)
        assert inserted == len(items)
        # Idempotent on second run
        assert seed_exercises(db) == len(items)


def test_muscle_groups(auth_client):
    authed = auth_client()
    response = authed.get("/api/v1/muscle-groups")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == len(MUSCLE_GROUPS)
    assert [item["id"] for item in data] == list(range(1, len(MUSCLE_GROUPS) + 1))
    assert [item["name"] for item in data] == MUSCLE_GROUPS


def test_exercises_search_filter_and_pagination(auth_client):
    seed_sample_exercises()
    authed = auth_client()

    # Accent-insensitive search
    response = authed.get("/api/v1/exercises", params={"q": "pajaros"})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["name"] == "Pájaros con mancuernas"
    assert body["items"][0]["muscle_group"] == {"id": 3, "name": "Hombro"}

    # Muscle group filter + alphabetical order
    response = authed.get("/api/v1/exercises", params={"muscle_group_id": 1})
    assert response.status_code == 200
    names = [item["name"] for item in response.json()["items"]]
    assert names == ["Flexiones", "Press banca con barra"]

    # Pagination
    page1 = authed.get("/api/v1/exercises", params={"limit": 2, "offset": 0}).json()
    page2 = authed.get("/api/v1/exercises", params={"limit": 2, "offset": 2}).json()
    assert page1["total"] == 4
    assert len(page1["items"]) == 2
    assert len(page2["items"]) == 2
    assert {i["id"] for i in page1["items"]}.isdisjoint({i["id"] for i in page2["items"]})

    # Empty search result
    empty = authed.get("/api/v1/exercises", params={"q": "inexistente"})
    assert empty.status_code == 200
    assert empty.json() == {"items": [], "total": 0}


def test_exercise_detail(auth_client):
    ids = seed_sample_exercises()
    authed = auth_client()

    response = authed.get(f"/api/v1/exercises/{ids[0]}")
    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "Press banca con barra"
    assert data["description"] == "Empuje plano con barra."
    assert data["equipment"] == "barra"
    assert data["is_bodyweight"] is False

    missing = authed.get("/api/v1/exercises/999999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "EXERCISE_NOT_FOUND"


def test_exercises_require_auth(client):
    assert client.get("/api/v1/muscle-groups").status_code == 401
    assert client.get("/api/v1/exercises").status_code == 401
    assert client.get("/api/v1/exercises/1").status_code == 401


def test_get_exercises_by_ids_contract():
    ids = seed_sample_exercises()
    with SessionLocal() as db:
        found = get_exercises_by_ids(db, [ids[0], ids[2], 999999])
        assert set(found.keys()) == {ids[0], ids[2]}
        assert found[ids[0]].name == "Press banca con barra"
        assert get_exercises_by_ids(db, []) == {}
