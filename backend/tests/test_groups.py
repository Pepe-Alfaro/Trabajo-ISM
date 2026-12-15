from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.core.db import SessionLocal
from app.db.base import (
    Exercise,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)


def _current_monday_utc() -> datetime:
    now = datetime.now(UTC)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return today_start - timedelta(days=today_start.weekday())


def test_create_list_and_join_public_and_private_groups(auth_client):
    alice = auth_client(username="alice", display_name="Alice")
    bob = auth_client(username="bob", display_name="Bob")

    # Create a public group and a private group
    res_pub = alice.post(
        "/api/v1/social/groups",
        json={"name": "  Fuerza Córdoba  ", "description": "  Grupo de mañanas ", "is_public": True},
    )
    assert res_pub.status_code == 201
    pub_group = res_pub.json()
    assert pub_group["name"] == "Fuerza Córdoba"
    assert pub_group["description"] == "Grupo de mañanas"
    assert pub_group["is_public"] is True
    assert pub_group["my_role"] == "admin"
    assert pub_group["member_count"] == 1
    assert len(pub_group["invite_code"]) == 8

    res_priv = alice.post(
        "/api/v1/social/groups",
        json={"name": "Privado Power", "is_public": False},
    )
    assert res_priv.status_code == 201
    priv_group = res_priv.json()
    assert priv_group["is_public"] is False

    # Discover public groups (accent-insensitive search, invite_code hidden for non-members)
    discover = bob.get("/api/v1/social/groups", params={"scope": "discover", "q": "cordoba"})
    assert discover.status_code == 200
    disc_data = discover.json()
    assert disc_data["total"] == 1
    assert disc_data["items"][0]["id"] == pub_group["id"]
    assert disc_data["items"][0]["is_member"] is False
    assert disc_data["items"][0]["invite_code"] is None

    # Bob cannot join private group directly by ID
    forbidden_join = bob.post(f"/api/v1/social/groups/{priv_group['id']}/join")
    assert forbidden_join.status_code == 403

    # Bob cannot view private group details
    assert bob.get(f"/api/v1/social/groups/{priv_group['id']}").status_code == 403

    # Bob joins public group directly
    joined_pub = bob.post(f"/api/v1/social/groups/{pub_group['id']}/join")
    assert joined_pub.status_code == 200
    assert joined_pub.json()["my_role"] == "member"
    assert joined_pub.json()["member_count"] == 2

    # Joining twice returns 409
    assert bob.post(f"/api/v1/social/groups/{pub_group['id']}/join").status_code == 409

    # Bob joins private group with lowercase/padded invite code
    code = priv_group["invite_code"]
    joined_priv = bob.post(
        "/api/v1/social/groups/join",
        json={"invite_code": f"  {code.lower()}  "},
    )
    assert joined_priv.status_code == 200
    assert joined_priv.json()["id"] == priv_group["id"]
    assert joined_priv.json()["member_count"] == 2

    # Invalid invite code returns 404
    assert bob.post("/api/v1/social/groups/join", json={"invite_code": "BADCODE9"}).status_code == 404

    # Bob's "mine" list contains both groups with invite codes visible
    mine = bob.get("/api/v1/social/groups", params={"scope": "mine"}).json()
    assert mine["total"] == 2
    assert all(item["is_member"] and item["invite_code"] is not None for item in mine["items"])


def test_group_admin_actions_and_leave_promotion(auth_client):
    alice = auth_client(username="alice_admin")
    bob = auth_client(username="bob_member")
    carol = auth_client(username="carol_member")

    group = alice.post(
        "/api/v1/social/groups",
        json={"name": "Club Calistenia", "is_public": True},
    ).json()
    group_id = group["id"]
    old_code = group["invite_code"]

    bob.post(f"/api/v1/social/groups/{group_id}/join")
    carol.post(f"/api/v1/social/groups/{group_id}/join")

    # Member cannot update group or regenerate invite code or kick members
    assert bob.patch(f"/api/v1/social/groups/{group_id}", json={"name": "Hack"}).status_code == 403
    assert bob.post(f"/api/v1/social/groups/{group_id}/invite-code/regenerate").status_code == 403
    assert (
        bob.delete(f"/api/v1/social/groups/{group_id}/members/{carol.user.id}").status_code == 403
    )

    # Admin updates group and regenerates invite code
    updated = alice.patch(
        f"/api/v1/social/groups/{group_id}",
        json={"name": "Club Calistenia Pro", "description": None, "is_public": False},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Club Calistenia Pro"
    assert updated.json()["description"] is None
    assert updated.json()["is_public"] is False

    regen = alice.post(f"/api/v1/social/groups/{group_id}/invite-code/regenerate")
    assert regen.status_code == 200
    assert regen.json()["invite_code"] != old_code

    # Admin removes Carol
    assert alice.delete(f"/api/v1/social/groups/{group_id}/members/{carol.user.id}").status_code == 204
    assert alice.delete(f"/api/v1/social/groups/{group_id}/members/{alice.user.id}").status_code == 400

    # Alice leaves -> Bob (oldest remaining member) is promoted to admin
    assert alice.delete(f"/api/v1/social/groups/{group_id}/members/me").status_code == 204
    detail = bob.get(f"/api/v1/social/groups/{group_id}").json()
    assert detail["my_role"] == "admin"
    assert detail["member_count"] == 1

    # Bob leaves -> empty group is deleted
    assert bob.delete(f"/api/v1/social/groups/{group_id}/members/me").status_code == 204
    assert bob.get(f"/api/v1/social/groups/{group_id}").status_code == 404


def test_group_feed_shows_finished_member_workouts_and_exercises(auth_client):
    alice = auth_client(username="alice_feed", display_name="Alice")
    bob = auth_client(username="bob_feed", display_name="Bob")
    outsider = auth_client(username="outsider_feed", display_name="Outsider")

    group = alice.post("/api/v1/social/groups", json={"name": "Push Pull Legs"}).json()
    group_id = group["id"]
    bob.post(f"/api/v1/social/groups/{group_id}/join")

    now = datetime.now(UTC)
    with SessionLocal.begin() as db:
        bench = Exercise(name="Press banca", muscle_group_id=1, equipment="barra", is_bodyweight=False)
        row = Exercise(name="Remo con barra", muscle_group_id=2, equipment="barra", is_bodyweight=False)
        db.add_all([bench, row])
        db.flush()

        # Alice finished workout (older)
        w_alice = Workout(
            user_id=alice.user.id,
            routine_name="Empuje",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=5),
            finished_at=now - timedelta(hours=4),
            duration_seconds=3600,
        )
        # Bob finished workout (newer)
        w_bob = Workout(
            user_id=bob.user.id,
            routine_name="Tirón",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=2),
            finished_at=now - timedelta(hours=1),
            duration_seconds=2700,
        )
        # Bob active workout (must NOT appear)
        w_bob_active = Workout(
            user_id=bob.user.id,
            routine_name="Activo",
            status=WorkoutStatus.active,
            started_at=now - timedelta(minutes=15),
        )
        # Outsider finished workout (must NOT appear)
        w_outsider = Workout(
            user_id=outsider.user.id,
            routine_name="Ajeno",
            status=WorkoutStatus.finished,
            started_at=now - timedelta(hours=2),
            finished_at=now - timedelta(minutes=30),
            duration_seconds=1800,
        )
        db.add_all([w_alice, w_bob, w_bob_active, w_outsider])
        db.flush()

        we_alice = WorkoutExercise(workout_id=w_alice.id, exercise_id=bench.id, position=0)
        we_bob = WorkoutExercise(workout_id=w_bob.id, exercise_id=row.id, position=0)
        db.add_all([we_alice, we_bob])
        db.flush()

        db.add_all(
            [
                WorkoutSet(workout_exercise_id=we_alice.id, set_number=1, weight_kg=Decimal("80.00"), reps=8, completed=True),
                WorkoutSet(workout_exercise_id=we_alice.id, set_number=2, weight_kg=Decimal("80.00"), reps=8, completed=False),
                WorkoutSet(workout_exercise_id=we_bob.id, set_number=1, weight_kg=Decimal("70.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_bob.id, set_number=2, weight_kg=Decimal("75.00"), reps=8, completed=True),
            ]
        )

    # Outsider cannot read the group feed
    assert outsider.get(f"/api/v1/social/groups/{group_id}/feed").status_code == 403

    # Feed returns Bob's workout first, then Alice's, including exercise details
    feed_res = alice.get(f"/api/v1/social/groups/{group_id}/feed", params={"limit": 10, "offset": 0})
    assert feed_res.status_code == 200
    feed = feed_res.json()
    assert feed["total"] == 2
    assert len(feed["items"]) == 2

    first, second = feed["items"]
    assert first["user"]["username"] == "bob_feed"
    assert first["routine_name"] == "Tirón"
    assert first["duration_seconds"] == 2700
    assert first["exercise_count"] == 1
    assert first["completed_sets"] == 2
    assert first["total_volume_kg"] == 1300.0
    assert len(first["exercises"]) == 1
    assert first["exercises"][0]["name"] == "Remo con barra"
    assert first["exercises"][0]["muscle_group"]["name"] == "Espalda"
    assert first["exercises"][0]["completed_sets"] == 2
    assert first["exercises"][0]["total_volume_kg"] == 1300.0
    assert first["exercises"][0]["max_weight_kg"] == 75.0

    assert second["user"]["username"] == "alice_feed"
    assert second["routine_name"] == "Empuje"
    assert second["completed_sets"] == 1
    assert second["total_volume_kg"] == 640.0
    assert second["exercises"][0]["name"] == "Press banca"
    assert second["exercises"][0]["completed_sets"] == 1
    assert second["exercises"][0]["max_weight_kg"] == 80.0


def test_finish_workout_endpoint_updates_group_feed_and_weekly_ranking(auth_client):
    alice = auth_client(username="alice_e2e")
    bob = auth_client(username="bob_e2e")

    group = alice.post("/api/v1/social/groups", json={"name": "E2E Club", "is_public": False}).json()
    group_id = group["id"]
    bob.post("/api/v1/social/groups/join", json={"invite_code": group["invite_code"]})

    with SessionLocal.begin() as db:
        bench = Exercise(name="Press inclinado", muscle_group_id=1, equipment="mancuernas", is_bodyweight=False)
        db.add(bench)
        db.flush()
        bench_id = bench.id

    # Bob starts a workout -> active workouts must NOT show in feed or ranking
    start_res = bob.post("/api/v1/workouts", json={"routine_id": None})
    assert start_res.status_code == 201
    workout_id = start_res.json()["id"]

    assert alice.get(f"/api/v1/social/groups/{group_id}/feed").json()["total"] == 0

    # Bob finishes the workout via the real finish endpoint
    finish_res = bob.post(
        f"/api/v1/workouts/{workout_id}/finish",
        json={
            "finished_at": datetime.now(UTC).isoformat(),
            "exercises": [
                {
                    "exercise_id": bench_id,
                    "position": 0,
                    "rest_seconds": 90,
                    "sets": [
                        {"set_number": 1, "weight_kg": 30.0, "reps": 10, "completed": True},
                        {"set_number": 2, "weight_kg": 32.5, "reps": 8, "completed": True},
                    ],
                }
            ],
        },
    )
    assert finish_res.status_code == 200

    # Now Alice sees Bob's finished workout & exercises in the group feed
    feed = alice.get(f"/api/v1/social/groups/{group_id}/feed").json()
    assert feed["total"] == 1
    item = feed["items"][0]
    assert item["workout_id"] == workout_id
    assert item["user"]["username"] == "bob_e2e"
    assert item["completed_sets"] == 2
    assert item["total_volume_kg"] == 560.0
    assert item["exercises"][0]["name"] == "Press inclinado"

    # And Bob leads the weekly ranking
    ranking = alice.get(f"/api/v1/social/groups/{group_id}/ranking").json()
    assert ranking["items"][0]["user"]["username"] == "bob_e2e"
    assert ranking["items"][0]["workouts_count"] == 1
    assert ranking["items"][0]["total_volume_kg"] == 560.0
    assert ranking["items"][1]["user"]["username"] == "alice_e2e"
    assert ranking["items"][1]["workouts_count"] == 0


def test_group_weekly_ranking_counts_and_volume_tiebreaker(auth_client):
    alice = auth_client(username="alice_rank")
    bob = auth_client(username="bob_rank")
    carol = auth_client(username="carol_rank")

    group = alice.post("/api/v1/social/groups", json={"name": "Ranking Semanal"}).json()
    group_id = group["id"]
    bob.post(f"/api/v1/social/groups/{group_id}/join")
    carol.post(f"/api/v1/social/groups/{group_id}/join")

    monday = _current_monday_utc()
    this_week_t1 = monday + timedelta(hours=10)
    this_week_t2 = monday + timedelta(hours=14)
    prev_week_t = monday - timedelta(days=2)

    with SessionLocal.begin() as db:
        squat = Exercise(name="Sentadilla", muscle_group_id=6, equipment="barra", is_bodyweight=False)
        db.add(squat)
        db.flush()

        # Alice: 1 workout this week with 2 completed sets (volume = 1200kg)
        w_alice = Workout(
            user_id=alice.user.id,
            routine_name="Pierna",
            status=WorkoutStatus.finished,
            started_at=this_week_t1 - timedelta(hours=1),
            finished_at=this_week_t1,
            duration_seconds=3600,
        )
        # Bob: 1 workout this week with 2 completed sets (volume = 1800kg -> beats Alice on tiebreak)
        w_bob_1 = Workout(
            user_id=bob.user.id,
            routine_name="Pierna Pesada",
            status=WorkoutStatus.finished,
            started_at=this_week_t2 - timedelta(hours=1),
            finished_at=this_week_t2,
            duration_seconds=2400,
        )
        # Bob: 1 workout last week (must NOT count for week_offset=0, MUST count for week_offset=-1)
        w_bob_prev = Workout(
            user_id=bob.user.id,
            routine_name="Semana Pasada",
            status=WorkoutStatus.finished,
            started_at=prev_week_t - timedelta(hours=1),
            finished_at=prev_week_t,
            duration_seconds=1800,
        )
        # Carol: only an active workout (0 finished workouts this week)
        w_carol_active = Workout(
            user_id=carol.user.id,
            routine_name="En curso",
            status=WorkoutStatus.active,
            started_at=this_week_t1,
        )
        db.add_all([w_alice, w_bob_1, w_bob_prev, w_carol_active])
        db.flush()

        we_alice = WorkoutExercise(workout_id=w_alice.id, exercise_id=squat.id, position=0)
        we_bob_1 = WorkoutExercise(workout_id=w_bob_1.id, exercise_id=squat.id, position=0)
        we_bob_prev = WorkoutExercise(workout_id=w_bob_prev.id, exercise_id=squat.id, position=0)
        db.add_all([we_alice, we_bob_1, we_bob_prev])
        db.flush()

        db.add_all(
            [
                WorkoutSet(workout_exercise_id=we_alice.id, set_number=1, weight_kg=Decimal("60.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_alice.id, set_number=2, weight_kg=Decimal("60.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_bob_1.id, set_number=1, weight_kg=Decimal("90.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_bob_1.id, set_number=2, weight_kg=Decimal("90.00"), reps=10, completed=True),
                WorkoutSet(workout_exercise_id=we_bob_prev.id, set_number=1, weight_kg=Decimal("50.00"), reps=10, completed=True),
            ]
        )

    ranking_res = alice.get(f"/api/v1/social/groups/{group_id}/ranking")
    assert ranking_res.status_code == 200
    ranking = ranking_res.json()
    assert ranking["group_id"] == group_id
    assert ranking["week_start"] == monday.date().isoformat()
    assert ranking["week_end"] == (monday + timedelta(days=6)).date().isoformat()

    items = ranking["items"]
    assert len(items) == 3

    # Bob is #1 (1 workout, 1800kg, duration 2400s - verifies no fan-out across 2 sets)
    assert items[0]["rank"] == 1
    assert items[0]["user"]["username"] == "bob_rank"
    assert items[0]["workouts_count"] == 1
    assert items[0]["total_volume_kg"] == 1800.0
    assert items[0]["total_duration_seconds"] == 2400

    # Alice is #2 (1 workout, 1200kg)
    assert items[1]["rank"] == 2
    assert items[1]["user"]["username"] == "alice_rank"
    assert items[1]["workouts_count"] == 1
    assert items[1]["total_volume_kg"] == 1200.0
    assert items[1]["total_duration_seconds"] == 3600

    # Carol is #3 (0 workouts)
    assert items[2]["rank"] == 3
    assert items[2]["user"]["username"] == "carol_rank"
    assert items[2]["workouts_count"] == 0
    assert items[2]["total_volume_kg"] == 0.0
    assert items[2]["total_duration_seconds"] == 0

    # Previous week shows Bob's previous-week workout
    prev_res = alice.get(f"/api/v1/social/groups/{group_id}/ranking", params={"week_offset": -1})
    assert prev_res.status_code == 200
    prev_items = prev_res.json()["items"]
    assert prev_items[0]["user"]["username"] == "bob_rank"
    assert prev_items[0]["workouts_count"] == 1
    assert prev_items[0]["total_volume_kg"] == 500.0
