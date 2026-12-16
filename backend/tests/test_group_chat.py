from uuid import uuid4

import pytest

from app.core.db import SessionLocal
from app.db.base import CommunityGroupMessage, Friendship, FriendshipStatus

URL = "/api/v1/social/groups"


@pytest.fixture
def group(auth_client):
    alice, bob, carol = (auth_client(username=name) for name in ("alice", "bob", "carol"))
    with SessionLocal.begin() as db:
        for friend in (bob, carol):
            db.add(
                Friendship(
                    requester_id=alice.user.id,
                    addressee_id=friend.user.id,
                    status=FriendshipStatus.accepted,
                )
            )
    body = {"name": "Los del lunes", "friend_ids": [str(bob.user.id), str(carol.user.id)]}
    group_id = alice.post(URL, json=body).json()["id"]
    join(bob)
    return group_id, alice, bob, carol


def join(client):
    invite = client.get(f"{URL}/invites").json()[0]
    assert client.post(f"{URL}/invites/{invite['id']}/accept").status_code == 200


def send(client, group_id, text="hola", client_id=None):
    body = {"client_id": str(client_id or uuid4()), "text": text}
    return client.post(f"{URL}/{group_id}/messages", json=body)


def texts(client, group_id, **params):
    page = client.get(f"{URL}/{group_id}/messages", params=params).json()
    return [item["text"] for item in page["items"]]


def summary(client):
    item = client.get(URL).json()[0]
    last = item["last_message"]
    return item["unread_count"], last and (last["user"]["username"], last["text"])


def test_send_and_list_newest_first(group):
    group_id, alice, bob, _ = group
    sent = send(alice, group_id, "  mañana\npierna? 💪 ")
    assert sent.status_code == 201
    assert sent.json()["text"] == "mañana\npierna? 💪"
    assert sent.json()["user"]["username"] == "alice"
    send(bob, group_id, "voy")
    assert texts(alice, group_id) == ["voy", "mañana\npierna? 💪"]


def test_pagination(group):
    group_id, alice, *_ = group
    ids = [send(alice, group_id, str(n)).json()["id"] for n in range(5)]
    first = alice.get(f"{URL}/{group_id}/messages", params={"limit": 2}).json()
    assert [item["text"] for item in first["items"]] == ["4", "3"]
    assert first["has_more"] is True
    rest = alice.get(f"{URL}/{group_id}/messages", params={"before": ids[3], "limit": 3}).json()
    assert [item["text"] for item in rest["items"]] == ["2", "1", "0"]
    assert rest["has_more"] is False


def test_retry_does_not_duplicate(group):
    group_id, alice, *_ = group
    client_id = uuid4()
    first, second = (send(alice, group_id, client_id=client_id) for _ in range(2))
    assert first.json()["id"] == second.json()["id"]
    assert len(texts(alice, group_id)) == 1


@pytest.mark.parametrize("text", ["", "  \n ", "\x00", "a" * 1001])
def test_rejects_invalid_text(group, text):
    group_id, alice, *_ = group
    assert send(alice, group_id, text).status_code == 422


def test_only_members_can_use_it(group):
    group_id, alice, _, carol = group
    message_id = send(alice, group_id).json()["id"]
    assert carol.get(f"{URL}/{group_id}/messages").status_code == 404
    assert send(carol, group_id).status_code == 404
    assert carol.delete(f"{URL}/{group_id}/messages/{message_id}").status_code == 404
    read = carol.put(f"{URL}/{group_id}/messages/read", json={"message_id": message_id})
    assert read.status_code == 404


def test_new_members_do_not_see_older_messages(group):
    group_id, alice, _, carol = group
    send(alice, group_id, "antes")
    join(carol)
    assert texts(carol, group_id) == []
    assert summary(carol) == (0, None)
    send(alice, group_id, "después")
    assert texts(carol, group_id) == ["después"]
    assert summary(carol) == (1, ("alice", "después"))


def test_unread_count(group):
    group_id, alice, bob, _ = group
    first = send(alice, group_id, "uno").json()["id"]
    last = send(alice, group_id, "dos").json()["id"]
    assert summary(alice) == (0, ("alice", "dos"))
    assert summary(bob) == (2, ("alice", "dos"))

    def read(message_id):
        url = f"{URL}/{group_id}/messages/read"
        assert bob.put(url, json={"message_id": message_id}).status_code == 204

    read(first)
    assert summary(bob)[0] == 1
    assert bob.get(f"{URL}/{group_id}/messages").json()["last_read_id"] == first
    read(last + 1000)
    read(first)
    assert summary(bob)[0] == 0
    send(alice, group_id, "tres")
    assert summary(bob)[0] == 1


def test_delete_permissions(group):
    group_id, alice, bob, _ = group
    from_alice = send(alice, group_id, "de alice").json()["id"]
    from_bob = send(bob, group_id, "de bob").json()["id"]
    assert bob.delete(f"{URL}/{group_id}/messages/{from_alice}").status_code == 403
    assert alice.delete(f"{URL}/{group_id}/messages/{from_bob}").status_code == 204
    assert alice.delete(f"{URL}/{group_id}/messages/{from_bob}").status_code == 404
    assert texts(bob, group_id) == ["de alice"]


def test_messages_survive_leaving_but_not_deleting_the_account(group):
    group_id, alice, bob, _ = group
    send(bob, group_id, "sigo aquí")
    bob.delete(f"{URL}/{group_id}/members/me")
    assert texts(alice, group_id) == ["sigo aquí"]
    bob.request("DELETE", "/api/v1/users/me", json={"password": "Sentadilla123"})
    assert texts(alice, group_id) == []


def test_groups_with_recent_messages_go_first(group):
    group_id, alice, *_ = group
    other = alice.post(URL, json={"name": "Abdominales"}).json()["id"]
    send(alice, group_id)
    assert [item["id"] for item in alice.get(URL).json()] == [group_id, other]
    alice.delete(f"{URL}/{group_id}")
    with SessionLocal() as db:
        assert db.query(CommunityGroupMessage).count() == 0
