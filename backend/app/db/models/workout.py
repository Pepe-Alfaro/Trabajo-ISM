import enum
from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base_class import Base


class WorkoutStatus(enum.StrEnum):
    active = "active"
    finished = "finished"


class Workout(Base):
    __tablename__ = "workouts"
    __table_args__ = (
        CheckConstraint("duration_seconds >= 0", name="duration_seconds"),
        Index(
            "uq_workouts_user_id_active",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index("ix_workouts_user_id_finished_at", "user_id", text("finished_at DESC")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    routine_id: Mapped[UUID | None] = mapped_column(ForeignKey("routines.id", ondelete="SET NULL"))
    routine_name: Mapped[str | None] = mapped_column(String(60))
    status: Mapped[WorkoutStatus] = mapped_column(Enum(WorkoutStatus, name="workout_status"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    duration_seconds: Mapped[int | None]
    shared_session_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("shared_sessions.id", ondelete="SET NULL")
    )
    live_exercise_name: Mapped[str | None] = mapped_column(String(120))
    live_completed_sets: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    live_total_sets: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    live_resting_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    live_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    live_snapshot: Mapped[list | None] = mapped_column(JSON().with_variant(JSONB(), "postgresql"))
