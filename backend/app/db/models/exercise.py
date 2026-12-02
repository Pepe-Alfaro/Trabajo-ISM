from sqlalchemy import ForeignKey, Identity, Index, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base_class import Base


class Exercise(Base):
    __tablename__ = "exercises"
    __table_args__ = (
        Index(
            "ix_exercises_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
    )

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    description: Mapped[str | None] = mapped_column(Text)
    muscle_group_id: Mapped[int] = mapped_column(ForeignKey("muscle_groups.id"), index=True)
    equipment: Mapped[str | None] = mapped_column(String(30))
    is_bodyweight: Mapped[bool] = mapped_column(server_default=false())
