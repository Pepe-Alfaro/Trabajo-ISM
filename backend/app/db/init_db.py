from sqlalchemy import text

from app.core.db import engine
from app.db.base import Base


def init_db() -> None:
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
        Base.metadata.create_all(conn)


if __name__ == "__main__":
    init_db()
    print(f"BBDD lista: {len(Base.metadata.tables)} tablas")
