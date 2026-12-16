from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | Sequence[str] | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("exercises", sa.Column("user_id", sa.Uuid(), nullable=True))
    op.add_column(
        "exercises",
        sa.Column("is_custom", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_foreign_key(
        op.f("fk_exercises_user_id_users"),
        "exercises",
        "users",
        ["user_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_check_constraint(op.f("ck_exercises_owner"), "exercises", "is_custom OR user_id IS NULL")
    op.drop_constraint(op.f("uq_exercises_name"), "exercises", type_="unique")
    op.create_index(
        "uq_exercises_catalog_name",
        "exercises",
        ["name"],
        unique=True,
        postgresql_where=sa.text("NOT is_custom"),
    )
    op.create_index(
        "uq_exercises_user_id_name_lower",
        "exercises",
        ["user_id", sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("is_custom"),
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM routine_exercises USING exercises "
        "WHERE exercises.id = routine_exercises.exercise_id AND exercises.is_custom"
    )
    op.execute(
        "DELETE FROM workout_sets USING workout_exercises, exercises "
        "WHERE workout_exercises.id = workout_sets.workout_exercise_id "
        "AND exercises.id = workout_exercises.exercise_id AND exercises.is_custom"
    )
    op.execute(
        "DELETE FROM workout_exercises USING exercises "
        "WHERE exercises.id = workout_exercises.exercise_id AND exercises.is_custom"
    )
    op.execute("DELETE FROM exercises WHERE is_custom")
    op.drop_index("uq_exercises_user_id_name_lower", table_name="exercises")
    op.drop_index("uq_exercises_catalog_name", table_name="exercises")
    op.create_unique_constraint(op.f("uq_exercises_name"), "exercises", ["name"])
    op.drop_constraint(op.f("ck_exercises_owner"), "exercises", type_="check")
    op.drop_constraint(op.f("fk_exercises_user_id_users"), "exercises", type_="foreignkey")
    op.drop_column("exercises", "is_custom")
    op.drop_column("exercises", "user_id")
