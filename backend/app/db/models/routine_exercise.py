from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base_class import Base


class RoutineExercise(Base):
    __tablename__ = "routine_exercises"
    __table_args__ = (
        CheckConstraint("position >= 0", name="position"),
        CheckConstraint("sets BETWEEN 1 AND 20", name="sets"),
        CheckConstraint("reps BETWEEN 1 AND 100", name="reps"),
        CheckConstraint("rest_seconds BETWEEN 0 AND 900", name="rest_seconds"),
        UniqueConstraint("routine_id", "position", deferrable=True, initially="IMMEDIATE"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    routine_id: Mapped[UUID] = mapped_column(ForeignKey("routines.id", ondelete="CASCADE"))
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id"))
    position: Mapped[int] = mapped_column(SmallInteger)
    sets: Mapped[int] = mapped_column(SmallInteger)
    reps: Mapped[int] = mapped_column(SmallInteger)
    rest_seconds: Mapped[int] = mapped_column(SmallInteger, server_default=text("90"))
