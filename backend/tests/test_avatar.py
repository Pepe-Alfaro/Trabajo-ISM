JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200
WEBP = b"RIFF\x00\x00\x00\x00WEBP" + b"0" * 200
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200


def test_upload_replace_get_and_delete_avatar(auth_client, client) -> None:
    user = auth_client(username="avatar_user")
    assert user.get("/api/v1/users/me").json()["avatar_url"] is None

    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    assert res.status_code == 200
    url = res.json()["avatar_url"]
    assert url.startswith(f"/api/v1/users/{user.user.id}/avatar?v=")
    assert "avatar_updated_at" not in res.json()

    image = client.get(url)
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/jpeg"
    assert image.content == JPEG

    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.png", PNG, "image/png")})
    assert res.status_code == 200
    assert client.get(res.json()["avatar_url"]).content == PNG

    res = user.delete("/api/v1/users/me/avatar")
    assert res.status_code == 200
    assert res.json()["avatar_url"] is None
    assert client.get(f"/api/v1/users/{user.user.id}/avatar").status_code == 404


def test_avatar_validation(auth_client, client) -> None:
    user = auth_client(username="avatar_bad")
    assert client.put("/api/v1/users/me/avatar", files={"file": ("a.jpg", JPEG, "image/jpeg")}).status_code == 401

    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.gif", b"GIF89a", "image/gif")})
    assert res.status_code == 415
    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.jpg", PNG, "image/jpeg")})
    assert res.status_code == 415
    big = b"\xff\xd8\xff" + b"0" * 1_600_000
    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.jpg", big, "image/jpeg")})
    assert res.status_code == 413


def test_avatar_accepts_webp_but_not_other_riff_files(auth_client, client) -> None:
    user = auth_client(username="avatar_webp")
    wav = b"RIFF\x00\x00\x00\x00WAVE" + b"0" * 200
    assert user.put("/api/v1/users/me/avatar", files={"file": ("a.webp", wav, "image/webp")}).status_code == 415

    res = user.put("/api/v1/users/me/avatar", files={"file": ("a.webp", WEBP, "image/webp")})
    assert res.status_code == 200
    image = client.get(res.json()["avatar_url"])
    assert image.headers["content-type"] == "image/webp"
    assert image.content == WEBP
