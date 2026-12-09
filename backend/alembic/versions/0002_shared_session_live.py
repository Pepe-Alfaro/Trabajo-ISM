from typing import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("workouts", sa.Column("live_exercise_name", sa.String(length=120), nullable=True))
    op.add_column(
        "workouts",
        sa.Column("live_completed_sets", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
    )
    op.add_column(
        "workouts",
        sa.Column("live_total_sets", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
    )
    op.add_column("workouts", sa.Column("live_resting_until", sa.DateTime(timezone=True), nullable=True))
    op.add_column("workouts", sa.Column("live_updated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("workouts", sa.Column("live_snapshot", postgresql.JSONB(), nullable=True))
    op.add_column("shared_sessions", sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("shared_sessions", sa.Column("ended_by_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_shared_sessions_ended_by_id_users"),
        "shared_sessions",
        "users",
        ["ended_by_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("fk_shared_sessions_ended_by_id_users"), "shared_sessions", type_="foreignkey")
    op.drop_column("shared_sessions", "ended_by_id")
    op.drop_column("shared_sessions", "ended_at")
    op.drop_column("workouts", "live_snapshot")
    op.drop_column("workouts", "live_updated_at")
    op.drop_column("workouts", "live_resting_until")
    op.drop_column("workouts", "live_total_sets")
    op.drop_column("workouts", "live_completed_sets")
    op.drop_column("workouts", "live_exercise_name")
