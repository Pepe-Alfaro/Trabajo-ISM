from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, Double, ForeignKey, Index, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base_class import Base


class Presence(Base):
    __tablename__ = "presences"
    __table_args__ = (Index(None, "lat", "lon"),)

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    workout_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("workouts.id", ondelete="SET NULL"), unique=True
    )
    lat: Mapped[float] = mapped_column(Double)
    lon: Mapped[float] = mapped_column(Double)
    muscle_group_id: Mapped[int | None] = mapped_column(ForeignKey("muscle_groups.id"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), index=True
    )
