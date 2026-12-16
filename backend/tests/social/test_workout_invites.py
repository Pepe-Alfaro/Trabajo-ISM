from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import update

from app.core.db import SessionLocal
from app.db.models.exercise import Exercise
from app.db.models.user import User
from app.db.models.workout_invite import WorkoutInvite


def _exercises() -> list[int]:
    with SessionLocal.begin() as db:
        squat = Exercise(name="Sentadilla invitación", muscle_group_id=6, equipment="barra")
        hip = Exercise(name="Hip thrust invitación", muscle_group_id=8, equipment="barra")
        db.add_all([squat, hip])
        db.flush()
        return [squat.id, hip.id]


def _routine(client, exercise_ids: list[int]) -> str:
    res = client.post(
        "/api/v1/routines",
        json={
            "name": "Pierna juntos",
            "exercises": [
                {"exercise_id": exercise_ids[0], "sets": 4, "reps": 8, "rest_seconds": 150},
                {"exercise_id": exercise_ids[1], "sets": 3, "reps": 10},
            ],
        },
    )
    assert res.status_code == 201
    return res.json()["id"]


def _start(client, routine_id: str | None = None) -> str:
    res = client.post("/api/v1/workouts", json={"routine_id": routine_id})
    assert res.status_code == 201
    return res.json()["id"]


def test_invite_endpoints_require_auth(client) -> None:
    assert client.get("/api/v1/social/invites").status_code == 401
    assert client.get("/api/v1/social/partners").status_code == 401
    assert client.post("/api/v1/social/invites", json={}).status_code == 401


def test_invite_validations(auth_client) -> None:
    alice = auth_client(username="inv_alice")
    bob = auth_client(username="inv_bob")

    res = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "NO_ACTIVE_WORKOUT"

    _start(alice)
    res = alice.post("/api/v1/social/invites", json={"receiver_id": str(alice.user.id)})
    assert res.status_code == 422

    with SessionLocal.begin() as db:
        db.execute(update(User).where(User.id == bob.user.id).values(accepts_requests=False))
    res = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "REQUESTS_DISABLED"


def test_friend_accepts_and_gets_same_routine(auth_client) -> None:
    alice = auth_client(username="inv_alice2")
    bob = auth_client(username="inv_bob2")
    routine_id = _routine(alice, _exercises())
    alice_workout = _start(alice, routine_id)

    sent = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)})
    assert sent.status_code == 201
    invite = sent.json()
    assert invite["routine_name"] == "Pierna juntos"
    assert invite["exercise_count"] == 2
    assert invite["status"] == "pending"

    received = bob.get("/api/v1/social/invites?box=received").json()
    assert [item["id"] for item in received] == [invite["id"]]
    assert received[0]["from"]["username"] == "inv_alice2"

    accepted = bob.post(f"/api/v1/social/invites/{invite['id']}/accept", json={})
    assert accepted.status_code == 200
    body = accepted.json()
    assert body["partner"]["username"] == "inv_alice2"
    workout = body["workout"]
    assert workout["routine_name"] == "Pierna juntos"
    assert workout["routine_id"] is None
    assert [ex["target_sets"] for ex in workout["exercises"]] == [4, 3]
    assert workout["exercises"][0]["rest_seconds"] == 150

    assert bob.get("/api/v1/workouts/active").json()["id"] == workout["id"]
    session_a = alice.get("/api/v1/social/session").json()["session"]
    session_b = bob.get("/api/v1/social/session").json()["session"]
    assert session_a["id"] == session_b["id"] == body["shared_session_id"]
    assert session_a["partner"]["username"] == "inv_bob2"

    assert alice.get("/api/v1/social/invites?box=sent").json()[0]["status"] == "accepted"
    assert bob.get("/api/v1/social/invites?box=received").json() == []
    again = bob.post(f"/api/v1/social/invites/{invite['id']}/accept", json={})
    assert again.status_code == 409

    partners = alice.get("/api/v1/social/partners").json()
    assert partners[0]["username"] == "inv_bob2"
    assert partners[0]["sessions_together"] == 1
    assert alice_workout


def test_accept_with_active_workout_requires_discard(auth_client) -> None:
    alice = auth_client(username="inv_alice3")
    bob = auth_client(username="inv_bob3")
    _start(alice, _routine(alice, _exercises()))
    bob_old = _start(bob)
    invite_id = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()["id"]

    blocked = bob.post(f"/api/v1/social/invites/{invite_id}/accept", json={})
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "ACTIVE_WORKOUT_EXISTS"

    ok = bob.post(f"/api/v1/social/invites/{invite_id}/accept", json={"discard_active": True})
    assert ok.status_code == 200
    assert ok.json()["workout"]["id"] != bob_old


def test_reject_cancel_replace_and_expire(auth_client) -> None:
    alice = auth_client(username="inv_alice4")
    bob = auth_client(username="inv_bob4")
    carol = auth_client(username="inv_carol4")
    alice_workout = _start(alice)

    first = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    second = alice.post("/api/v1/social/invites", json={"receiver_id": str(carol.user.id)}).json()
    assert bob.get("/api/v1/social/invites?box=received").json() == []
    assert len(carol.get("/api/v1/social/invites?box=received").json()) == 1
    assert bob.post(f"/api/v1/social/invites/{first['id']}/accept", json={}).status_code == 409

    assert carol.post(f"/api/v1/social/invites/{second['id']}/reject").status_code == 204
    statuses = {item["id"]: item["status"] for item in alice.get("/api/v1/social/invites?box=sent").json()}
    assert statuses == {first["id"]: "cancelled", second["id"]: "rejected"}

    third = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    assert alice.post(f"/api/v1/social/invites/{third['id']}/cancel").status_code == 204
    assert bob.get("/api/v1/social/invites?box=received").json() == []

    fourth = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    with SessionLocal.begin() as db:
        db.execute(
            update(WorkoutInvite)
            .where(WorkoutInvite.id == fourth["id"])
            .values(created_at=datetime.now(UTC) - timedelta(minutes=31))
        )
    assert bob.get("/api/v1/social/invites?box=received").json() == []

    fifth = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    assert alice.delete(f"/api/v1/workouts/{alice_workout}").status_code == 204
    assert bob.get("/api/v1/social/invites?box=received").json() == []
    assert fifth


def test_sender_sees_expired_invite(auth_client) -> None:
    alice = auth_client(username="inv_alice5")
    bob = auth_client(username="inv_bob5")
    _start(alice)
    invite = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    with SessionLocal.begin() as db:
        db.execute(
            update(WorkoutInvite)
            .where(WorkoutInvite.id == invite["id"])
            .values(created_at=datetime.now(UTC) - timedelta(minutes=31))
        )

    sent = alice.get("/api/v1/social/invites?box=sent").json()
    assert [(item["id"], item["status"]) for item in sent] == [(invite["id"], "cancelled")]


def test_can_invite_again_after_partner_leaves(auth_client) -> None:
    alice = auth_client(username="inv_alice6")
    bob = auth_client(username="inv_bob6")
    carol = auth_client(username="inv_carol6")
    _start(alice)
    invite = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()
    bob_workout = bob.post(f"/api/v1/social/invites/{invite['id']}/accept", json={}).json()["workout"]["id"]

    blocked = alice.post("/api/v1/social/invites", json={"receiver_id": str(carol.user.id)})
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "ALREADY_SHARED"

    assert bob.delete(f"/api/v1/workouts/{bob_workout}").status_code == 204
    again = alice.post("/api/v1/social/invites", json={"receiver_id": str(carol.user.id)})
    assert again.status_code == 201
    assert carol.post(f"/api/v1/social/invites/{again.json()['id']}/accept", json={}).status_code == 200


def test_partner_search(auth_client) -> None:
    me = auth_client(username="search_me")
    auth_client(username="gymbro_one")
    auth_client(username="gymbro_two")
    hidden = auth_client(username="gymbro_hidden")
    with SessionLocal.begin() as db:
        db.execute(update(User).where(User.id == hidden.user.id).values(accepts_requests=False))

    assert me.get("/api/v1/social/partners").json() == []
    found = [item["username"] for item in me.get("/api/v1/social/partners?q=@GymBro").json()]
    assert found == ["gymbro_one", "gymbro_two"]
    assert me.get("/api/v1/social/partners?q=search").json() == []


def test_only_each_side_can_answer_or_cancel_an_invite(auth_client) -> None:
    alice = auth_client(username="inv_alice7")
    bob = auth_client(username="inv_bob7")
    carol = auth_client(username="inv_carol7")
    _start(alice)

    unknown = alice.post("/api/v1/social/invites", json={"receiver_id": str(uuid4())})
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "USER_NOT_FOUND"

    invite_id = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()["id"]
    for intruder in (alice, carol):
        assert intruder.post(f"/api/v1/social/invites/{invite_id}/accept", json={}).status_code == 404
        assert intruder.post(f"/api/v1/social/invites/{invite_id}/reject").status_code == 404
    assert bob.post(f"/api/v1/social/invites/{invite_id}/cancel").status_code == 404
    assert bob.post(f"/api/v1/social/invites/{invite_id}/accept", json={}).status_code == 200


def test_accept_fails_without_touching_own_workout_if_sender_is_gone(auth_client) -> None:
    alice = auth_client(username="inv_alice8")
    bob = auth_client(username="inv_bob8")
    with SessionLocal.begin() as db:
        exercise = Exercise(name="Remo invitación", muscle_group_id=2, equipment="barra")
        db.add(exercise)
        db.flush()
        exercise_id = exercise.id
    alice_workout = _start(alice)
    bob_workout = _start(bob)
    invite_id = alice.post("/api/v1/social/invites", json={"receiver_id": str(bob.user.id)}).json()["id"]
    finished = alice.post(
        f"/api/v1/workouts/{alice_workout}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": exercise_id,
                    "position": 0,
                    "sets": [{"set_number": 1, "weight_kg": 60, "reps": 10, "completed": True}],
                }
            ],
        },
    )
    assert finished.status_code == 200

    gone = bob.post(f"/api/v1/social/invites/{invite_id}/accept", json={"discard_active": True})
    assert gone.status_code == 409
    assert gone.json()["error"]["code"] == "INVITE_NOT_PENDING"
    assert bob.get("/api/v1/workouts/active").json()["id"] == bob_workout
