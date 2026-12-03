from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.create_table('muscle_groups',
    sa.Column('id', sa.SmallInteger(), autoincrement=False, nullable=False),
    sa.Column('name', sa.String(length=30), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_muscle_groups')),
    sa.UniqueConstraint('name', name=op.f('uq_muscle_groups_name'))
    )
    op.create_table('users',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('username', sa.String(length=30), nullable=False),
    sa.Column('email', sa.String(length=255), nullable=False),
    sa.Column('password_hash', sa.String(length=255), nullable=False),
    sa.Column('display_name', sa.String(length=60), nullable=True),
    sa.Column('height_cm', sa.SmallInteger(), nullable=True),
    sa.Column('weight_kg', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('accepts_requests', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('privacy_accepted_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('height_cm BETWEEN 50 AND 260', name=op.f('ck_users_height_cm')),
    sa.CheckConstraint('weight_kg > 0', name=op.f('ck_users_weight_kg')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users'))
    )
    op.create_table('exercises',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('name', sa.String(length=80), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('muscle_group_id', sa.SmallInteger(), nullable=False),
    sa.Column('equipment', sa.String(length=30), nullable=True),
    sa.Column('is_bodyweight', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.ForeignKeyConstraint(['muscle_group_id'], ['muscle_groups.id'], name=op.f('fk_exercises_muscle_group_id_muscle_groups')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_exercises')),
    sa.UniqueConstraint('name', name=op.f('uq_exercises_name'))
    )
    op.create_index(op.f('ix_exercises_muscle_group_id'), 'exercises', ['muscle_group_id'], unique=False)
    op.create_index('ix_exercises_name_trgm', 'exercises', ['name'], unique=False, postgresql_using='gin', postgresql_ops={'name': 'gin_trgm_ops'})
    op.create_table('refresh_tokens',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('token_hash', sa.CHAR(length=64), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_refresh_tokens_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_refresh_tokens')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_refresh_tokens_token_hash'))
    )
    op.create_index(op.f('ix_refresh_tokens_user_id'), 'refresh_tokens', ['user_id'], unique=False)
    op.create_table('routines',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('name', sa.String(length=60), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_routines_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_routines'))
    )
    op.create_table('training_requests',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('sender_id', sa.Uuid(), nullable=False),
    sa.Column('receiver_id', sa.Uuid(), nullable=False),
    sa.Column('message', sa.String(length=200), nullable=True),
    sa.Column('status', sa.Enum('pending', 'accepted', 'rejected', 'cancelled', name='request_status'), server_default='pending', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('responded_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint('sender_id <> receiver_id', name=op.f('ck_training_requests_distinct_users')),
    sa.ForeignKeyConstraint(['receiver_id'], ['users.id'], name=op.f('fk_training_requests_receiver_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['sender_id'], ['users.id'], name=op.f('fk_training_requests_sender_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_training_requests'))
    )
    op.create_index(op.f('ix_training_requests_receiver_id'), 'training_requests', ['receiver_id'], unique=False)
    op.create_table('routine_exercises',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('routine_id', sa.Uuid(), nullable=False),
    sa.Column('exercise_id', sa.Integer(), nullable=False),
    sa.Column('position', sa.SmallInteger(), nullable=False),
    sa.Column('sets', sa.SmallInteger(), nullable=False),
    sa.Column('reps', sa.SmallInteger(), nullable=False),
    sa.Column('rest_seconds', sa.SmallInteger(), server_default=sa.text('90'), nullable=False),
    sa.CheckConstraint('position >= 0', name=op.f('ck_routine_exercises_position')),
    sa.CheckConstraint('reps BETWEEN 1 AND 100', name=op.f('ck_routine_exercises_reps')),
    sa.CheckConstraint('rest_seconds BETWEEN 0 AND 900', name=op.f('ck_routine_exercises_rest_seconds')),
    sa.CheckConstraint('sets BETWEEN 1 AND 20', name=op.f('ck_routine_exercises_sets')),
    sa.ForeignKeyConstraint(['exercise_id'], ['exercises.id'], name=op.f('fk_routine_exercises_exercise_id_exercises')),
    sa.ForeignKeyConstraint(['routine_id'], ['routines.id'], name=op.f('fk_routine_exercises_routine_id_routines'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_routine_exercises')),
    sa.UniqueConstraint('routine_id', 'position', deferrable=True, initially='IMMEDIATE', name=op.f('uq_routine_exercises_routine_id_position'))
    )
    op.create_table('shared_sessions',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('request_id', sa.Uuid(), nullable=True),
    sa.Column('user_a_id', sa.Uuid(), nullable=True),
    sa.Column('user_b_id', sa.Uuid(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['request_id'], ['training_requests.id'], name=op.f('fk_shared_sessions_request_id_training_requests'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_a_id'], ['users.id'], name=op.f('fk_shared_sessions_user_a_id_users'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_b_id'], ['users.id'], name=op.f('fk_shared_sessions_user_b_id_users'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_shared_sessions')),
    sa.UniqueConstraint('request_id', name=op.f('uq_shared_sessions_request_id'))
    )
    op.create_table('workouts',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('routine_id', sa.Uuid(), nullable=True),
    sa.Column('routine_name', sa.String(length=60), nullable=True),
    sa.Column('status', sa.Enum('active', 'finished', name='workout_status'), nullable=False),
    sa.Column('started_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('finished_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('duration_seconds', sa.Integer(), nullable=True),
    sa.Column('shared_session_id', sa.Uuid(), nullable=True),
    sa.CheckConstraint('duration_seconds >= 0', name=op.f('ck_workouts_duration_seconds')),
    sa.ForeignKeyConstraint(['routine_id'], ['routines.id'], name=op.f('fk_workouts_routine_id_routines'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['shared_session_id'], ['shared_sessions.id'], name=op.f('fk_workouts_shared_session_id_shared_sessions'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_workouts_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_workouts'))
    )
    op.create_index('uq_workouts_user_id_active', 'workouts', ['user_id'], unique=True, postgresql_where=sa.text("status = 'active'"))
    op.create_table('presences',
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('workout_id', sa.Uuid(), nullable=False),
    sa.Column('lat', sa.Double(), nullable=False),
    sa.Column('lon', sa.Double(), nullable=False),
    sa.Column('muscle_group_id', sa.SmallInteger(), nullable=True),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['muscle_group_id'], ['muscle_groups.id'], name=op.f('fk_presences_muscle_group_id_muscle_groups')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_presences_user_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['workout_id'], ['workouts.id'], name=op.f('fk_presences_workout_id_workouts'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', name=op.f('pk_presences')),
    sa.UniqueConstraint('workout_id', name=op.f('uq_presences_workout_id'))
    )
    op.create_index(op.f('ix_presences_lat_lon'), 'presences', ['lat', 'lon'], unique=False)
    op.create_index(op.f('ix_presences_updated_at'), 'presences', ['updated_at'], unique=False)
    op.create_table('workout_exercises',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('workout_id', sa.Uuid(), nullable=False),
    sa.Column('exercise_id', sa.Integer(), nullable=False),
    sa.Column('position', sa.SmallInteger(), nullable=False),
    sa.Column('rest_seconds', sa.SmallInteger(), server_default=sa.text('90'), nullable=False),
    sa.ForeignKeyConstraint(['exercise_id'], ['exercises.id'], name=op.f('fk_workout_exercises_exercise_id_exercises')),
    sa.ForeignKeyConstraint(['workout_id'], ['workouts.id'], name=op.f('fk_workout_exercises_workout_id_workouts'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_workout_exercises'))
    )
    op.create_index(op.f('ix_workout_exercises_exercise_id'), 'workout_exercises', ['exercise_id'], unique=False)
    op.create_table('workout_sets',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('workout_exercise_id', sa.Uuid(), nullable=False),
    sa.Column('set_number', sa.SmallInteger(), nullable=False),
    sa.Column('weight_kg', sa.Numeric(precision=6, scale=2), nullable=False),
    sa.Column('reps', sa.SmallInteger(), nullable=False),
    sa.Column('completed', sa.Boolean(), nullable=False),
    sa.CheckConstraint('reps > 0', name=op.f('ck_workout_sets_reps')),
    sa.CheckConstraint('set_number >= 1', name=op.f('ck_workout_sets_set_number')),
    sa.CheckConstraint('weight_kg >= 0', name=op.f('ck_workout_sets_weight_kg')),
    sa.ForeignKeyConstraint(['workout_exercise_id'], ['workout_exercises.id'], name=op.f('fk_workout_sets_workout_exercise_id_workout_exercises'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_workout_sets')),
    sa.UniqueConstraint('workout_exercise_id', 'set_number', name=op.f('uq_workout_sets_workout_exercise_id_set_number'))
    )
    op.create_index('uq_users_username_lower', 'users', [sa.text('lower(username)')], unique=True)
    op.create_index('uq_users_email_lower', 'users', [sa.text('lower(email)')], unique=True)
    op.create_index('uq_routines_user_id_name_lower', 'routines', ['user_id', sa.text('lower(name)')], unique=True)
    op.create_index('uq_training_requests_pending_pair', 'training_requests', [sa.text('least(sender_id, receiver_id)'), sa.text('greatest(sender_id, receiver_id)')], unique=True, postgresql_where=sa.text("status = 'pending'"))
    op.create_index('ix_workouts_user_id_finished_at', 'workouts', ['user_id', sa.text('finished_at DESC')], unique=False)


def downgrade() -> None:
    op.drop_table('workout_sets')
    op.drop_index(op.f('ix_workout_exercises_exercise_id'), table_name='workout_exercises')
    op.drop_table('workout_exercises')
    op.drop_index(op.f('ix_presences_updated_at'), table_name='presences')
    op.drop_index(op.f('ix_presences_lat_lon'), table_name='presences')
    op.drop_table('presences')
    op.drop_index('uq_workouts_user_id_active', table_name='workouts', postgresql_where=sa.text("status = 'active'"))
    op.drop_table('workouts')
    op.drop_table('shared_sessions')
    op.drop_table('routine_exercises')
    op.drop_index(op.f('ix_training_requests_receiver_id'), table_name='training_requests')
    op.drop_table('training_requests')
    op.drop_table('routines')
    op.drop_index(op.f('ix_refresh_tokens_user_id'), table_name='refresh_tokens')
    op.drop_table('refresh_tokens')
    op.drop_index('ix_exercises_name_trgm', table_name='exercises', postgresql_using='gin', postgresql_ops={'name': 'gin_trgm_ops'})
    op.drop_index(op.f('ix_exercises_muscle_group_id'), table_name='exercises')
    op.drop_table('exercises')
    op.drop_table('users')
    op.drop_table('muscle_groups')
    op.execute("DROP TYPE workout_status")
    op.execute("DROP TYPE request_status")
