from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest

from app.core.db import SessionLocal
from app.db.base import (
    CommunityGroup,
    CommunityGroupMember,
    Exercise,
    Friendship,
    FriendshipStatus,
    GroupRole,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)

NOW = datetime.now(UTC)


@pytest.fixture
def pair(auth_client):
    return auth_client(username="alice"), auth_client(username="bob", height_cm=180)


def relate(a, b, status=FriendshipStatus.accepted):
    with SessionLocal.begin() as db:
        db.add(Friendship(requester_id=a.user.id, addressee_id=b.user.id, status=status))


def group_of(viewer, person, joined_at):
    with SessionLocal.begin() as db:
        group = CommunityGroup(name="Los del lunes")
        db.add(group)
        db.flush()
        for client, when in ((viewer, NOW), (person, joined_at)):
            db.add(
                CommunityGroupMember(
                    group_id=group.id, user_id=client.user.id, role=GroupRole.member, joined_at=when
                )
            )


def add_workout(client, finished_at, lifts, status=WorkoutStatus.finished):
    with SessionLocal.begin() as db:
        workout = Workout(
            user_id=client.user.id,
            status=status,
            started_at=finished_at - timedelta(hours=1),
            finished_at=finished_at if status == WorkoutStatus.finished else None,
            duration_seconds=3600,
        )
        db.add(workout)
        db.flush()
        for position, (name, *sets) in enumerate(lifts):
            exercise = db.query(Exercise).filter_by(name=name).one_or_none()
            if exercise is None:
                exercise = Exercise(
                    name=name, muscle_group_id=2, is_custom=True, equipment="polea"
                )
                db.add(exercise)
                db.flush()
            item = WorkoutExercise(
                workout_id=workout.id, exercise_id=exercise.id, position=position
            )
            db.add(item)
            db.flush()
            for number, (weight, reps, completed) in enumerate(sets, start=1):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=item.id,
                        set_number=number,
                        weight_kg=Decimal(weight),
                        reps=reps,
                        completed=completed,
                    )
                )


def profile(viewer, person):
    return viewer.get(f"/api/v1/users/{person.user.id}/profile")


def workouts(viewer, person, **params):
    return viewer.get(f"/api/v1/users/{person.user.id}/workouts", params=params)


def test_friend_profile(pair):
    alice, bob = pair
    relate(alice, bob)
    add_workout(bob, NOW - timedelta(days=30), [("Remo raro", (80, 5, True), (80, 8, True))])
    add_workout(
        bob,
        NOW,
        [
            ("Remo raro", (70, 10, True), (200, 1, False)),
            ("Curl raro", (20, 12, True)),
            ("Plancha rara", (0, 30, True)),
        ],
    )
    add_workout(bob, NOW, [("Remo raro", (300, 1, True))], status=WorkoutStatus.active)
    body = profile(alice, bob).json()
    assert body["user"]["username"] == "bob"
    assert set(body["user"]) == {"user_id", "username", "display_name", "avatar_url"}
    assert (body["relation"], body["request_id"]) == ("friend", None)
    assert body["workouts_visible"] is True
    assert (body["workouts_this_week"], body["workouts_total"]) == (1, 2)
    best = [(item["name"], item["weight_kg"], item["reps"]) for item in body["best_lifts"]]
    assert best == [("Remo raro", 80, 8), ("Curl raro", 20, 12)]
    page = workouts(alice, bob, limit=1).json()
    assert page["total"] == 2
    assert [item["name"] for item in page["items"][0]["exercises"]] == [
        "Remo raro",
        "Curl raro",
        "Plancha rara",
    ]


def test_strangers_and_missing_people_are_not_found(pair):
    alice, bob = pair
    relate(alice, bob, FriendshipStatus.pending)
    for call in (profile, workouts):
        assert call(alice, bob).status_code == 404
        assert call(alice, alice).status_code == 404
    assert alice.get(f"/api/v1/users/{uuid4()}/profile").status_code == 404


def test_friend_who_does_not_share(pair):
    alice, bob = pair
    relate(alice, bob)
    add_workout(bob, NOW, [("Remo raro", (80, 5, True))])
    assert bob.patch("/api/v1/users/me", json={"shares_workouts": False}).status_code == 200
    body = profile(alice, bob).json()
    assert body["workouts_visible"] is False
    assert (body["workouts_total"], body["best_lifts"]) == (0, [])
    assert workouts(alice, bob).json() == {"items": [], "total": 0}


@pytest.mark.parametrize("friends", [True, False])
def test_group_members_only_see_workouts_since_joining(pair, friends):
    alice, bob = pair
    if friends:
        relate(alice, bob)
        bob.patch("/api/v1/users/me", json={"shares_workouts": False})
    group_of(alice, bob, NOW - timedelta(days=2))
    add_workout(bob, NOW - timedelta(days=5), [("Remo raro", (100, 5, True))])
    add_workout(bob, NOW - timedelta(days=1), [("Remo raro", (80, 5, True))])
    body = profile(alice, bob).json()
    assert body["relation"] == ("friend" if friends else "none")
    assert (body["workouts_visible"], body["workouts_total"]) == (True, 1)
    assert [item["weight_kg"] for item in body["best_lifts"]] == [80]
    assert workouts(alice, bob).json()["total"] == 1


def test_pending_request_in_a_shared_group(pair):
    alice, bob = pair
    relate(alice, bob, FriendshipStatus.pending)
    group_of(alice, bob, NOW)
    sent, received = profile(alice, bob).json(), profile(bob, alice).json()
    assert (sent["relation"], received["relation"]) == ("sent", "received")
    assert sent["request_id"] == received["request_id"] is not None
