from collections.abc import Callable, Iterator
from itertools import count

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import BACKEND_DIR, settings

base_url = make_url(settings.database_url)
test_url = base_url.set(database=f"{base_url.database}_test")
settings.database_url = test_url.render_as_string(hide_password=False)

from alembic import command
from alembic.config import Config

from app.core.db import SessionLocal, engine
from app.core.security import (
    create_access_token,
    hash_password,
    new_refresh_token,
    refresh_token_expiry,
)
from app.db.base import Base, RefreshToken, User
from app.db.seed import seed_muscle_groups
from app.main import app

PASSWORD = "Sentadilla123"


@pytest.fixture(scope="session", autouse=True)
def database() -> Iterator[None]:
    admin = create_engine(base_url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{test_url.database}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{test_url.database}"'))
    admin.dispose()
    command.upgrade(Config(BACKEND_DIR / "alembic.ini"), "head")
    with SessionLocal.begin() as db:
        seed_muscle_groups(db)
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def clean_tables() -> Iterator[None]:
    yield
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables if t.name != "muscle_groups")
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def create_user() -> Callable[..., User]:
    numbers = count(1)

    def _create(password: str = PASSWORD, **fields) -> User:
        n = next(numbers)
        fields.setdefault("username", f"user{n}")
        fields.setdefault("email", f"user{n}@uco.es")
        with SessionLocal.begin() as db:
            user = User(password_hash=hash_password(password), privacy_accepted_at=text("now()"), **fields)
            db.add(user)
            db.flush()
            db.refresh(user)
        return user

    return _create


@pytest.fixture
def auth_client(create_user: Callable[..., User]) -> Callable[..., TestClient]:
    def _make(user: User | None = None, **fields) -> TestClient:
        user = user or create_user(**fields)
        refresh_token, token_hash = new_refresh_token()
        with SessionLocal.begin() as db:
            session = RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=refresh_token_expiry())
            db.add(session)
            db.flush()
            session_id = session.id
        access_token = create_access_token(user.id, session_id)
        authed = TestClient(app, headers={"Authorization": f"Bearer {access_token}"})
        authed.user = user
        authed.refresh_token = refresh_token
        authed.session_id = session_id
        return authed

    return _make
