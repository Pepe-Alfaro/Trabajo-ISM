from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Identity, Index, String, Text, false, text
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
        CheckConstraint("is_custom OR user_id IS NULL", name="owner"),
        Index(
            "uq_exercises_catalog_name",
            "name",
            unique=True,
            postgresql_where=text("NOT is_custom"),
        ),
        Index(
            "uq_exercises_user_id_name_lower",
            "user_id",
            text("lower(name)"),
            unique=True,
            postgresql_where=text("is_custom"),
        ),
    )

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str | None] = mapped_column(Text)
    muscle_group_id: Mapped[int] = mapped_column(ForeignKey("muscle_groups.id"), index=True)
    equipment: Mapped[str | None] = mapped_column(String(30))
    is_bodyweight: Mapped[bool] = mapped_column(server_default=false())
    is_custom: Mapped[bool] = mapped_column(server_default=false())
    user_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
