from datetime import UTC, datetime, time, timedelta
from decimal import Decimal

import pytest

from app.core.db import SessionLocal
from app.db.base import (
    CommunityGroup,
    CommunityGroupInvite,
    CommunityGroupMember,
    Exercise,
    Friendship,
    FriendshipStatus,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.utils.groups_service import LOCAL_TIMEZONE

URL = "/api/v1/social/groups"


@pytest.fixture
def people(auth_client):
    alice, bob, carol = (auth_client(username=name) for name in ("alice", "bob", "carol"))
    befriend(alice, bob)
    befriend(bob, carol)
    return alice, bob, carol


def befriend(a, b):
    with SessionLocal.begin() as db:
        db.add(
            Friendship(
                requester_id=a.user.id, addressee_id=b.user.id, status=FriendshipStatus.accepted
            )
        )


def create(client, *friends, name="Los del lunes"):
    body = {"name": name, "friend_ids": [str(friend.user.id) for friend in friends]}
    return client.post(URL, json=body)


def accept(client):
    invite = client.get(f"{URL}/invites").json()[0]
    return client.post(f"{URL}/invites/{invite['id']}/accept")


def joined_group(admin, *members):
    group_id = create(admin, *members).json()["id"]
    for member in members:
        assert accept(member).status_code == 200
    return group_id


def invite(client, group_id, *friends):
    ids = [str(friend.user.id) for friend in friends]
    return client.post(f"{URL}/{group_id}/invites", json={"friend_ids": ids})


def set_joined(group_id, client, when):
    with SessionLocal.begin() as db:
        db.get(CommunityGroupMember, (group_id, client.user.id)).joined_at = when


def add_workout(client, finished_at, weight=50, status=WorkoutStatus.finished):
    with SessionLocal.begin() as db:
        exercise = Exercise(
            name="Remo raro", muscle_group_id=2, is_custom=True, equipment="polea"
        )
        workout = Workout(
            user_id=client.user.id,
            routine_name="Espalda",
            status=status,
            started_at=finished_at - timedelta(hours=1),
            finished_at=finished_at if status == WorkoutStatus.finished else None,
            duration_seconds=3600,
        )
        db.add_all([exercise, workout])
        db.flush()
        item = WorkoutExercise(workout_id=workout.id, exercise_id=exercise.id, position=0)
        db.add(item)
        db.flush()
        for number, completed in enumerate((True, True, False), start=1):
            db.add(
                WorkoutSet(
                    workout_exercise_id=item.id,
                    set_number=number,
                    weight_kg=Decimal(weight),
                    reps=10,
                    completed=completed,
                )
            )
        return str(workout.id)


def test_create_and_accept_invite(people):
    alice, bob, carol = people
    created = create(alice, bob, name="  Los   del lunes ")
    assert created.status_code == 201
    group = created.json()
    assert (group["name"], group["my_role"], group["member_count"]) == ("Los del lunes", "admin", 1)

    invites = bob.get(f"{URL}/invites").json()
    assert [(i["group_name"], i["sender"]["username"], i["member_count"]) for i in invites] == [
        ("Los del lunes", "alice", 1)
    ]
    assert bob.get(URL).json() == []
    assert bob.get(f"{URL}/{group['id']}").status_code == 404

    foreign = carol.post(f"{URL}/invites/{invites[0]['id']}/accept")
    assert foreign.status_code == 404

    joined = accept(bob)
    assert joined.json()["my_role"] == "member"
    assert [m["user"]["username"] for m in joined.json()["members"]] == ["alice", "bob"]
    assert bob.get(f"{URL}/invites").json() == []
    assert bob.post(f"{URL}/invites/{invites[0]['id']}/accept").status_code == 404
    assert bob.get(URL).json() == [
        {
            "id": group["id"],
            "name": "Los del lunes",
            "member_count": 2,
            "my_role": "member",
            "unread_count": 0,
            "last_message": None,
        }
    ]


def test_reject_invite(people):
    alice, bob, _ = people
    group_id = create(alice, bob).json()["id"]
    invite_id = bob.get(f"{URL}/invites").json()[0]["id"]
    assert bob.post(f"{URL}/invites/{invite_id}/reject").status_code == 204
    assert bob.get(f"{URL}/invites").json() == []
    assert bob.get(f"{URL}/{group_id}").status_code == 404
    assert invite(alice, group_id, bob).status_code == 204
    assert len(bob.get(f"{URL}/invites").json()) == 1


def test_only_friends_can_be_invited(people):
    alice, bob, carol = people
    assert create(alice, carol).status_code == 403
    assert alice.get(URL).json() == []
    group_id = joined_group(alice, bob)
    assert invite(alice, group_id, carol).status_code == 403
    assert invite(carol, group_id, bob).status_code == 404
    assert invite(bob, group_id, carol).status_code == 204
    assert accept(carol).json()["member_count"] == 3


def test_candidates_and_repeated_invites(people, auth_client):
    alice, bob, carol = people
    dave = auth_client(username="dave")
    befriend(alice, dave)
    group_id = joined_group(alice, bob)
    assert invite(alice, group_id, dave, bob).status_code == 204
    assert invite(alice, group_id, dave).status_code == 204
    assert len(dave.get(f"{URL}/invites").json()) == 1
    assert bob.get(f"{URL}/invites").json() == []
    candidates = alice.get(f"{URL}/{group_id}/candidates").json()
    assert [(c["username"], c["invited"]) for c in candidates] == [("dave", True)]
    assert carol.get(f"{URL}/{group_id}/candidates").status_code == 404


@pytest.mark.parametrize("name", ["", " a ", "a" * 61, None])
def test_rejects_invalid_names(auth_client, name):
    assert auth_client().post(URL, json={"name": name}).status_code == 422


def test_admin_permissions(people):
    alice, bob, carol = people
    group_id = joined_group(alice, bob)
    assert bob.patch(f"{URL}/{group_id}", json={"name": "Otro"}).status_code == 403
    assert bob.delete(f"{URL}/{group_id}").status_code == 403
    assert bob.delete(f"{URL}/{group_id}/members/{alice.user.id}").status_code == 403
    assert alice.patch(f"{URL}/{group_id}", json={"name": "Otro"}).json()["name"] == "Otro"
    assert alice.delete(f"{URL}/{group_id}/members/{alice.user.id}").status_code == 400
    assert alice.delete(f"{URL}/{group_id}/members/{carol.user.id}").status_code == 404
    assert alice.delete(f"{URL}/{group_id}").status_code == 204
    assert bob.get(URL).json() == []


def test_removed_member_loses_access_and_their_invites(people):
    alice, bob, carol = people
    group_id = joined_group(alice, bob)
    invite(bob, group_id, carol)
    assert alice.delete(f"{URL}/{group_id}/members/{bob.user.id}").status_code == 204
    for path in ("", "/feed", "/ranking"):
        assert bob.get(f"{URL}/{group_id}{path}").status_code == 404
    assert carol.get(f"{URL}/invites").json() == []


def test_leaving_promotes_the_oldest_member(people):
    alice, bob, carol = people
    group_id = joined_group(alice, bob)
    invite(bob, group_id, carol)
    accept(carol)
    assert alice.delete(f"{URL}/{group_id}/members/me").status_code == 204
    assert bob.get(f"{URL}/{group_id}").json()["my_role"] == "admin"
    assert carol.get(f"{URL}/{group_id}").json()["my_role"] == "member"
    bob.delete(f"{URL}/{group_id}/members/me")
    carol.delete(f"{URL}/{group_id}/members/me")
    with SessionLocal() as db:
        assert db.query(CommunityGroup).count() == 0


def test_deleting_the_account_hands_over_or_removes_the_group(people):
    alice, bob, _ = people
    group_id = joined_group(alice, bob)
    create(alice, bob, name="Solo Alice")
    body = {"password": "Sentadilla123"}
    assert alice.request("DELETE", "/api/v1/users/me", json=body).status_code == 204
    assert bob.get(f"{URL}/{group_id}").json()["my_role"] == "admin"
    with SessionLocal() as db:
        assert db.query(CommunityGroup).count() == 1
        assert db.query(CommunityGroupInvite).count() == 0


def test_feed_only_shows_workouts_since_joining(people):
    alice, bob, carol = people
    group_id = joined_group(alice, bob)
    now = datetime.now(UTC)
    set_joined(group_id, alice, now - timedelta(days=10))
    set_joined(group_id, bob, now - timedelta(days=2))
    add_workout(bob, now - timedelta(days=3))
    add_workout(carol, now - timedelta(hours=3))
    add_workout(bob, now, status=WorkoutStatus.active)
    older = add_workout(alice, now - timedelta(days=5))
    newer = add_workout(bob, now - timedelta(days=1), weight=70)

    feed = alice.get(f"{URL}/{group_id}/feed").json()
    assert feed["total"] == 2
    assert [item["workout_id"] for item in feed["items"]] == [newer, older]
    first = feed["items"][0]
    assert first["user"]["username"] == "bob"
    assert (first["completed_sets"], first["total_volume_kg"]) == (2, 1400)
    exercise = first["exercises"][0]
    assert (exercise["name"], exercise["completed_sets"], exercise["max_weight_kg"]) == (
        "Remo raro",
        2,
        70,
    )
    page = alice.get(f"{URL}/{group_id}/feed", params={"limit": 1, "offset": 1}).json()
    assert [item["workout_id"] for item in page["items"]] == [older]


def test_ranking_counts_workouts_and_shares_position(people):
    alice, bob, carol = people
    group_id = joined_group(alice, bob)
    invite(bob, group_id, carol)
    accept(carol)
    today = datetime.now(LOCAL_TIMEZONE).date()
    monday = datetime.combine(today - timedelta(days=today.weekday()), time(), LOCAL_TIMEZONE)
    for member in (alice, bob, carol):
        set_joined(group_id, member, monday - timedelta(days=20))
    with SessionLocal.begin() as db:
        db.get(CommunityGroup, group_id).created_at = monday - timedelta(days=20)

    add_workout(alice, monday + timedelta(minutes=30), weight=20)
    add_workout(bob, monday + timedelta(minutes=40), weight=200)
    add_workout(carol, monday - timedelta(minutes=30))

    ranking = alice.get(f"{URL}/{group_id}/ranking").json()
    assert ranking["week_start"] == monday.date().isoformat()
    assert ranking["week_end"] == (monday.date() + timedelta(days=6)).isoformat()
    assert ranking["has_previous"] is True
    assert [(e["rank"], e["user"]["username"], e["workouts_count"]) for e in ranking["items"]] == [
        (1, "alice", 1),
        (1, "bob", 1),
        (3, "carol", 0),
    ]
    assert ranking["items"][1]["total_volume_kg"] == 4000
    assert ranking["items"][1]["total_duration_seconds"] == 3600

    previous = alice.get(f"{URL}/{group_id}/ranking", params={"week_offset": -1}).json()
    assert previous["items"][0]["user"]["username"] == "carol"
    assert previous["items"][0]["workouts_count"] == 1


def test_ranking_ignores_workouts_before_joining(people):
    alice, bob, _ = people
    group_id = joined_group(alice, bob)
    add_workout(bob, datetime.now(UTC) - timedelta(minutes=5))
    ranking = alice.get(f"{URL}/{group_id}/ranking").json()
    assert [entry["workouts_count"] for entry in ranking["items"]] == [0, 0]
    assert ranking["has_previous"] is False


def test_groups_require_auth(client):
    assert client.get(URL).status_code == 401
    assert client.get(f"{URL}/invites").status_code == 401
