import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.core.db import SessionLocal
from app.db.models.exercise import Exercise
from app.db.models.presence import Presence
from app.db.models.shared_session import SharedSession
from app.db.models.training_request import RequestStatus, TrainingRequest
from app.db.models.user import User
from app.db.models.workout import Workout, WorkoutStatus
from app.db.models.workout_set import WorkoutSet


def _start_workout(client) -> str:
    res = client.post("/api/v1/workouts", json={"routine_id": None})
    assert res.status_code == 201
    return res.json()["id"]


def test_social_nearby_and_requests_require_auth(client) -> None:
    assert client.get("/api/v1/social/nearby?lat=37.88&lon=-4.77").status_code == 401
    assert client.get("/api/v1/social/requests").status_code == 401
    assert (
        client.post("/api/v1/social/requests", json={"receiver_id": str(uuid.uuid4())}).status_code
        == 401
    )
    assert client.post(f"/api/v1/social/requests/{uuid.uuid4()}/accept").status_code == 401
    assert client.post(f"/api/v1/social/requests/{uuid.uuid4()}/reject").status_code == 401
    assert client.post(f"/api/v1/social/requests/{uuid.uuid4()}/cancel").status_code == 401


def test_nearby_requires_visibility_filters_distance_and_shows_request_status(auth_client) -> None:
    me = auth_client(username="carlos_me")
    close_user = auth_client(username="marcos_close")
    mid_user = auth_client(username="pepe_mid", accepts_requests=False)
    far_user = auth_client(username="aitor_far")
    expired_user = auth_client(username="elias_expired")

    # Must be visible before querying nearby
    no_vis = me.get("/api/v1/social/nearby?lat=37.88&lon=-4.77")
    assert no_vis.status_code == 403
    assert no_vis.json()["error"]["code"] == "MUST_BE_VISIBLE"

    for c in (me, close_user, mid_user, far_user, expired_user):
        _start_workout(c)

    me.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    # ~22 m away
    close_user.post(
        "/api/v1/social/visibility", json={"lat": 37.8802, "lon": -4.77, "muscle_group_id": 1}
    )
    # ~167 m away
    mid_user.post(
        "/api/v1/social/visibility", json={"lat": 37.8815, "lon": -4.77, "muscle_group_id": 6}
    )
    # ~1112 m away (> 500 m)
    far_user.post(
        "/api/v1/social/visibility", json={"lat": 37.89, "lon": -4.77, "muscle_group_id": 2}
    )
    # ~22 m away but expired
    expired_user.post(
        "/api/v1/social/visibility", json={"lat": 37.8802, "lon": -4.77, "muscle_group_id": 3}
    )
    with SessionLocal.begin() as db:
        db.execute(
            update(Presence)
            .where(Presence.user_id == expired_user.user.id)
            .values(updated_at=datetime.now(UTC) - timedelta(minutes=4))
        )

    # close_user sends a request to me -> request_status="received" from me's perspective
    req = close_user.post("/api/v1/social/requests", json={"receiver_id": str(me.user.id)})
    assert req.status_code == 201

    res = me.get("/api/v1/social/nearby?lat=37.88&lon=-4.77")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 2

    # Sorted closest-first, never exposes lat/lon
    assert items[0] == {
        "user_id": str(close_user.user.id),
        "username": "marcos_close",
        "display_name": None,
        "avatar_url": None,
        "training": True,
        "friend_relation": "none",
        "distance_label": "< 50 m",
        "muscle_group": {"id": 1, "name": "Pecho"},
        "accepts_requests": True,
        "request_status": "received",
    }
    assert items[1] == {
        "user_id": str(mid_user.user.id),
        "username": "pepe_mid",
        "display_name": None,
        "avatar_url": None,
        "training": True,
        "friend_relation": "none",
        "distance_label": "< 200 m",
        "muscle_group": {"id": 6, "name": "Cuádriceps"},
        "accepts_requests": False,
        "request_status": None,
    }
    assert "lat" not in items[0] and "lon" not in items[0]


def test_send_request_validations_and_conflicts(auth_client) -> None:
    sender = auth_client(username="req_sender")
    receiver = auth_client(username="req_receiver")
    disabled = auth_client(username="req_disabled", accepts_requests=False)
    far = auth_client(username="req_far")

    # Self-request -> 422
    self_res = sender.post("/api/v1/social/requests", json={"receiver_id": str(sender.user.id)})
    assert self_res.status_code == 422

    # Sender not visible -> 403 MUST_BE_VISIBLE
    no_vis = sender.post("/api/v1/social/requests", json={"receiver_id": str(receiver.user.id)})
    assert no_vis.status_code == 403
    assert no_vis.json()["error"]["code"] == "MUST_BE_VISIBLE"

    for c in (sender, receiver, disabled, far):
        _start_workout(c)

    sender.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})

    # Receiver not visible -> 409 RECEIVER_NOT_AVAILABLE
    not_vis = sender.post("/api/v1/social/requests", json={"receiver_id": str(receiver.user.id)})
    assert not_vis.status_code == 409
    assert not_vis.json()["error"]["code"] == "RECEIVER_NOT_AVAILABLE"

    # Receiver too far -> 409 RECEIVER_NOT_AVAILABLE
    far.post("/api/v1/social/visibility", json={"lat": 37.89, "lon": -4.77, "muscle_group_id": 1})
    too_far = sender.post("/api/v1/social/requests", json={"receiver_id": str(far.user.id)})
    assert too_far.status_code == 409
    assert too_far.json()["error"]["code"] == "RECEIVER_NOT_AVAILABLE"

    # Receiver has accepts_requests=False -> 409 REQUESTS_DISABLED
    disabled.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    disabled_res = sender.post("/api/v1/social/requests", json={"receiver_id": str(disabled.user.id)})
    assert disabled_res.status_code == 409
    assert disabled_res.json()["error"]["code"] == "REQUESTS_DISABLED"

    # Message > 200 chars -> 422
    receiver.post("/api/v1/social/visibility", json={"lat": 37.8801, "lon": -4.77, "muscle_group_id": 2})
    too_long = sender.post(
        "/api/v1/social/requests",
        json={"receiver_id": str(receiver.user.id), "message": "x" * 201},
    )
    assert too_long.status_code == 422

    # Valid send -> 201
    created = sender.post(
        "/api/v1/social/requests",
        json={"receiver_id": str(receiver.user.id), "message": "¿Hacemos pecho juntos?"},
    )
    assert created.status_code == 201
    data = created.json()
    assert data["from"] == {"user_id": str(sender.user.id), "username": "req_sender", "avatar_url": None}
    assert data["to"] == {"user_id": str(receiver.user.id), "username": "req_receiver", "avatar_url": None}
    assert data["status"] == "pending"
    assert data["from_muscle_group"] == "Pecho"
    assert data["distance_label"] == "< 50 m"

    # Duplicate pending in same direction or reverse direction -> 409 REQUEST_ALREADY_PENDING
    dup_same = sender.post("/api/v1/social/requests", json={"receiver_id": str(receiver.user.id)})
    assert dup_same.status_code == 409
    assert dup_same.json()["error"]["code"] == "REQUEST_ALREADY_PENDING"

    dup_rev = receiver.post("/api/v1/social/requests", json={"receiver_id": str(sender.user.id)})
    assert dup_rev.status_code == 409
    assert dup_rev.json()["error"]["code"] == "REQUEST_ALREADY_PENDING"


def test_list_requests_reject_and_cancel_rules(auth_client) -> None:
    alice = auth_client(username="alice_req")
    bob = auth_client(username="bob_req")
    carol = auth_client(username="carol_req")

    for c in (alice, bob):
        _start_workout(c)
    alice.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    bob.post("/api/v1/social/visibility", json={"lat": 37.8801, "lon": -4.77, "muscle_group_id": 2})

    req1_id = alice.post("/api/v1/social/requests", json={"receiver_id": str(bob.user.id)}).json()["id"]

    # Sender or third party cannot reject; receiver cannot cancel
    assert alice.post(f"/api/v1/social/requests/{req1_id}/reject").status_code == 404
    assert carol.post(f"/api/v1/social/requests/{req1_id}/reject").status_code == 404
    assert bob.post(f"/api/v1/social/requests/{req1_id}/cancel").status_code == 404

    # Bob rejects
    rej = bob.post(f"/api/v1/social/requests/{req1_id}/reject")
    assert rej.status_code == 200
    assert rej.json() == {"status": "rejected"}

    # Cannot reject/accept/cancel once no longer pending
    again = bob.post(f"/api/v1/social/requests/{req1_id}/reject")
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "REQUEST_NOT_PENDING"

    # New request, Alice cancels
    req2_id = alice.post("/api/v1/social/requests", json={"receiver_id": str(bob.user.id)}).json()["id"]
    can = alice.post(f"/api/v1/social/requests/{req2_id}/cancel")
    assert can.status_code == 200
    assert can.json() == {"status": "cancelled"}

    # Listing without status returns last 24h across all statuses; with status filters
    assert len(bob.get("/api/v1/social/requests?box=received").json()) == 2
    assert bob.get("/api/v1/social/requests?box=received&status=pending").json() == []
    assert len(alice.get("/api/v1/social/requests?box=sent&status=cancelled").json()) == 1

    # Old >24h request excluded when status is omitted
    with SessionLocal.begin() as db:
        db.execute(
            update(TrainingRequest)
            .where(TrainingRequest.id == uuid.UUID(req1_id))
            .values(created_at=datetime.now(UTC) - timedelta(hours=25))
        )
    assert len(bob.get("/api/v1/social/requests?box=received").json()) == 1


def test_accept_unavailable_when_sender_not_visible_or_out_of_range(auth_client) -> None:
    alice = auth_client(username="alice_unavail")
    bob = auth_client(username="bob_unavail")
    for c in (alice, bob):
        _start_workout(c)

    alice.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    bob.post("/api/v1/social/visibility", json={"lat": 37.8801, "lon": -4.77, "muscle_group_id": 1})

    req_id = alice.post("/api/v1/social/requests", json={"receiver_id": str(bob.user.id)}).json()["id"]

    # Sender moves > 500 m away
    alice.put("/api/v1/social/visibility", json={"lat": 37.89, "lon": -4.77, "muscle_group_id": 1})
    res = bob.post(f"/api/v1/social/requests/{req_id}/accept")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "SENDER_NOT_AVAILABLE"


def test_visible_before_starting_workout_can_train_together(auth_client) -> None:
    alice = auth_client(username="alice_early")
    bob = auth_client(username="bob_early")
    alice.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    bob.post("/api/v1/social/visibility", json={"lat": 37.8801, "lon": -4.77})
    _start_workout(alice)
    _start_workout(bob)

    nearby = bob.get("/api/v1/social/nearby?lat=37.8801&lon=-4.77").json()
    assert [(item["username"], item["training"]) for item in nearby] == [("alice_early", True)]

    req_id = alice.post("/api/v1/social/requests", json={"receiver_id": str(bob.user.id)}).json()["id"]
    assert bob.post(f"/api/v1/social/requests/{req_id}/accept").status_code == 200


def test_two_users_shared_session_full_flow(auth_client) -> None:
    """A envía, B acepta (cancela otras pendientes), ambos finalizan y la sesión compartida queda separada."""
    user_a = auth_client(username="user_a_e2e")
    user_b = auth_client(username="user_b_e2e")
    user_c = auth_client(username="user_c_extra")

    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca E2E", muscle_group_id=1, equipment="barra")
        squat = Exercise(name="Sentadilla E2E", muscle_group_id=6, equipment="barra")
        db.add_all([bench, squat])
        db.flush()
        bench_id, squat_id = bench.id, squat.id

    workout_a_id = _start_workout(user_a)
    workout_b_id = _start_workout(user_b)
    _start_workout(user_c)

    user_a.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77, "muscle_group_id": 1})
    user_b.post("/api/v1/social/visibility", json={"lat": 37.8802, "lon": -4.77, "muscle_group_id": 1})
    user_c.post("/api/v1/social/visibility", json={"lat": 37.8803, "lon": -4.77, "muscle_group_id": 6})

    # A sees B nearby and sends request
    nearby_a = user_a.get("/api/v1/social/nearby?lat=37.88&lon=-4.77").json()
    assert any(item["user_id"] == str(user_b.user.id) for item in nearby_a)

    req_ab = user_a.post(
        "/api/v1/social/requests",
        json={"receiver_id": str(user_b.user.id), "message": "¡Vamos!"},
    )
    assert req_ab.status_code == 201
    req_ab_id = req_ab.json()["id"]

    # Extra pending request involving B and C (must be cancelled when B accepts A)
    req_cb = user_c.post("/api/v1/social/requests", json={"receiver_id": str(user_b.user.id)})
    assert req_cb.status_code == 201
    req_cb_id = req_cb.json()["id"]

    # B checks received and accepts A's request
    received_b = user_b.get("/api/v1/social/requests?box=received&status=pending").json()
    assert len(received_b) == 2

    accepted = user_b.post(f"/api/v1/social/requests/{req_ab_id}/accept")
    assert accepted.status_code == 200
    accept_body = accepted.json()
    assert accept_body["request_id"] == req_ab_id
    assert accept_body["status"] == "accepted"
    assert accept_body["partner"] == {"user_id": str(user_a.user.id), "username": "user_a_e2e", "avatar_url": None}
    shared_session_id = accept_body["shared_session_id"]

    # Both workouts share shared_session_id, and req_cb was cancelled
    with SessionLocal() as db:
        wa = db.get(Workout, uuid.UUID(workout_a_id))
        wb = db.get(Workout, uuid.UUID(workout_b_id))
        assert wa is not None and wb is not None
        assert str(wa.shared_session_id) == shared_session_id
        assert str(wb.shared_session_id) == shared_session_id
        assert db.get(SharedSession, uuid.UUID(shared_session_id)) is not None
        other_req = db.get(TrainingRequest, uuid.UUID(req_cb_id))
        assert other_req is not None and other_req.status == RequestStatus.cancelled

    # Both finish with their own independent exercises and sets
    now = datetime.now(UTC)
    fin_a = user_a.post(
        f"/api/v1/workouts/{workout_a_id}/finish",
        json={
            "finished_at": now.isoformat(),
            "exercises": [
                {
                    "exercise_id": bench_id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [{"set_number": 1, "weight_kg": 100.0, "reps": 5, "completed": True}],
                }
            ],
        },
    )
    fin_b = user_b.post(
        f"/api/v1/workouts/{workout_b_id}/finish",
        json={
            "finished_at": now.isoformat(),
            "exercises": [
                {
                    "exercise_id": squat_id,
                    "position": 0,
                    "rest_seconds": 120,
                    "sets": [{"set_number": 1, "weight_kg": 120.0, "reps": 8, "completed": True}],
                }
            ],
        },
    )
    assert fin_a.status_code == 200 and fin_a.json()["is_shared"] is True
    assert fin_b.status_code == 200 and fin_b.json()["is_shared"] is True
    assert fin_a.json()["total_volume_kg"] == 500.0
    assert fin_b.json()["total_volume_kg"] == 960.0

    assert user_a.get("/api/v1/social/visibility").json()["visible"] is True
    nearby_after = user_a.get("/api/v1/social/nearby", params={"lat": 37.88, "lon": -4.77}).json()
    partner_entry = next(item for item in nearby_after if item["user_id"] == str(user_b.user.id))
    assert partner_entry["training"] is False

    with SessionLocal() as db:
        finished_shared = list(
            db.scalars(
                select(Workout).where(
                    Workout.shared_session_id == uuid.UUID(shared_session_id),
                    Workout.status == WorkoutStatus.finished,
                )
            ).all()
        )
        assert len(finished_shared) == 2
        assert {w.user_id for w in finished_shared} == {user_a.user.id, user_b.user.id}
        all_sets = list(db.scalars(select(WorkoutSet)).all())
        assert len(all_sets) == 2


def test_accept_request_rules(auth_client) -> None:
    alice = auth_client(username="alice_rules")
    bob = auth_client(username="bob_rules")
    alice.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    bob.post("/api/v1/social/visibility", json={"lat": 37.8801, "lon": -4.77})

    unknown = alice.post("/api/v1/social/requests", json={"receiver_id": str(uuid.uuid4())})
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "USER_NOT_FOUND"

    created = alice.post(
        "/api/v1/social/requests", json={"receiver_id": str(bob.user.id), "message": "   "}
    ).json()
    assert created["message"] is None
    path = f"/api/v1/social/requests/{created['id']}/accept"

    assert alice.post(path).status_code == 404
    without_workouts = bob.post(path)
    assert without_workouts.status_code == 409
    assert without_workouts.json()["error"]["code"] == "SENDER_NOT_AVAILABLE"

    with SessionLocal() as db:
        assert db.get(TrainingRequest, uuid.UUID(created["id"])).status == RequestStatus.pending
        assert db.scalar(select(SharedSession)) is None


def test_accept_request_twice_is_rejected(auth_client) -> None:
    alice = auth_client(username="alice_twice")
    bob = auth_client(username="bob_twice")
    for user in (alice, bob):
        _start_workout(user)
        user.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77})
    created = alice.post("/api/v1/social/requests", json={"receiver_id": str(bob.user.id)}).json()
    path = f"/api/v1/social/requests/{created['id']}/accept"

    assert bob.post(path).status_code == 200
    again = bob.post(path)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "REQUEST_NOT_PENDING"
