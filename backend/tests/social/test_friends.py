def test_friend_request_flow(auth_client) -> None:
    ana = auth_client(username="ana_f", display_name="Ana López")
    ben = auth_client(username="ben_f")
    cid = auth_client(username="cid_f")

    assert ana.get("/api/v1/friends").json() == []

    found = ana.get("/api/v1/friends/search", params={"q": "@BEN"}).json()
    assert [(u["username"], u["relation"]) for u in found] == [("ben_f", "none")]
    assert [u["username"] for u in ben.get("/api/v1/friends/search", params={"q": "lópez"}).json()] == ["ana_f"]

    sent = ana.post("/api/v1/friends/requests", json={"user_id": str(ben.user.id)})
    assert sent.status_code == 201
    assert sent.json()["relation"] == "sent"
    request_id = sent.json()["request_id"]

    again = ana.post("/api/v1/friends/requests", json={"user_id": str(ben.user.id)})
    assert again.json() == {"relation": "sent", "request_id": request_id}

    received = ben.get("/api/v1/friends/requests").json()
    assert [r["user"]["username"] for r in received["received"]] == ["ana_f"]
    assert received["sent"] == []
    assert ben.get("/api/v1/friends/search", params={"q": "ana"}).json()[0]["relation"] == "received"

    assert cid.post(f"/api/v1/friends/requests/{request_id}/accept").status_code == 404
    accepted = ben.post(f"/api/v1/friends/requests/{request_id}/accept")
    assert accepted.status_code == 200
    assert accepted.json()["relation"] == "friend"

    friends = ana.get("/api/v1/friends").json()
    assert [(f["username"], f["activity"], f["sessions_together"]) for f in friends] == [("ben_f", "offline", 0)]
    assert ben.get("/api/v1/friends").json()[0]["username"] == "ana_f"

    assert ana.delete(f"/api/v1/friends/{ben.user.id}").status_code == 204
    assert ben.get("/api/v1/friends").json() == []
    assert ana.delete(f"/api/v1/friends/{ben.user.id}").status_code == 404


def test_crossed_requests_become_friends_and_reject(auth_client) -> None:
    ana = auth_client(username="ana_x")
    ben = auth_client(username="ben_x")
    cid = auth_client(username="cid_x")

    ana.post("/api/v1/friends/requests", json={"user_id": str(ben.user.id)})
    crossed = ben.post("/api/v1/friends/requests", json={"user_id": str(ana.user.id)})
    assert crossed.json()["relation"] == "friend"

    sent = cid.post("/api/v1/friends/requests", json={"user_id": str(ana.user.id)}).json()
    assert ana.delete(f"/api/v1/friends/requests/{sent['request_id']}").status_code == 204
    assert cid.get("/api/v1/friends/requests").json() == {"received": [], "sent": []}

    assert ana.post("/api/v1/friends/requests", json={"user_id": str(ana.user.id)}).status_code == 422


def test_friend_activity_and_partner_candidates(auth_client) -> None:
    ana = auth_client(username="ana_a")
    ben = auth_client(username="ben_a")
    cid = auth_client(username="cid_a")
    for other in (ben, cid):
        request_id = ana.post("/api/v1/friends/requests", json={"user_id": str(other.user.id)}).json()["request_id"]
        other.post(f"/api/v1/friends/requests/{request_id}/accept")

    assert ben.post("/api/v1/workouts", json={"routine_id": None}).status_code == 201
    assert cid.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.77}).status_code == 200

    activity = {f["username"]: f["activity"] for f in ana.get("/api/v1/friends").json()}
    assert activity == {"ben_a": "training", "cid_a": "visible"}
    assert [f["username"] for f in ana.get("/api/v1/friends").json()] == ["ben_a", "cid_a"]

    candidates = ana.get("/api/v1/social/partners").json()
    assert {c["username"] for c in candidates} == {"ben_a", "cid_a"}
    assert all(c["is_friend"] for c in candidates)

    assert ana.post("/api/v1/social/visibility", json={"lat": 37.88, "lon": -4.7701}).status_code == 200
    nearby = ana.get("/api/v1/social/nearby", params={"lat": 37.88, "lon": -4.7701}).json()
    assert [(n["username"], n["training"], n["friend_relation"]) for n in nearby] == [("cid_a", False, "friend")]
