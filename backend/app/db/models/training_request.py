import enum
from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base_class import Base


class RequestStatus(enum.StrEnum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    cancelled = "cancelled"


class TrainingRequest(Base):
    __tablename__ = "training_requests"
    __table_args__ = (
        CheckConstraint("sender_id <> receiver_id", name="distinct_users"),
        Index(
            "uq_training_requests_pending_pair",
            text("least(sender_id, receiver_id)"),
            text("greatest(sender_id, receiver_id)"),
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    sender_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    receiver_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    message: Mapped[str | None] = mapped_column(String(200))
    status: Mapped[RequestStatus] = mapped_column(
        Enum(RequestStatus, name="request_status"), server_default="pending"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
