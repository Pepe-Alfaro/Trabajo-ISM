from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(op.f("fk_presences_workout_id_workouts"), "presences", type_="foreignkey")
    op.alter_column("presences", "workout_id", existing_type=sa.Uuid(), nullable=True)
    op.create_foreign_key(
        op.f("fk_presences_workout_id_workouts"),
        "presences",
        "workouts",
        ["workout_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.execute("DELETE FROM presences WHERE workout_id IS NULL")
    op.drop_constraint(op.f("fk_presences_workout_id_workouts"), "presences", type_="foreignkey")
    op.alter_column("presences", "workout_id", existing_type=sa.Uuid(), nullable=False)
    op.create_foreign_key(
        op.f("fk_presences_workout_id_workouts"),
        "presences",
        "workouts",
        ["workout_id"],
        ["id"],
        ondelete="CASCADE",
    )
