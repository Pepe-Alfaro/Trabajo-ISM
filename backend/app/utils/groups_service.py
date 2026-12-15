import secrets
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import (
    CommunityGroup,
    CommunityGroupMember,
    Exercise,
    GroupRole,
    MuscleGroup,
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.auth import avatar_url_for
from app.models.exercises import MuscleGroupOut
from app.models.groups import (
    GroupCreateIn,
    GroupDetailOut,
    GroupFeedExerciseOut,
    GroupFeedResponse,
    GroupFeedWorkoutOut,
    GroupListItemOut,
    GroupListResponse,
    GroupListScope,
    GroupMemberOut,
    GroupRankingEntryOut,
    GroupUpdateIn,
    GroupUserOut,
    GroupWeeklyRankingOut,
)
from app.utils.search import accent_insensitive_contains

INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITE_CODE_LENGTH = 8
INVITE_CODE_CONSTRAINT = "uq_community_groups_invite_code"


def _generate_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))


def _to_group_user(
    user_id: UUID,
    username: str,
    display_name: str | None,
    avatar_updated_at: datetime | None,
) -> GroupUserOut:
    return GroupUserOut(
        id=user_id,
        username=username,
        display_name=display_name,
        avatar_url=avatar_url_for(user_id, avatar_updated_at),
    )


def _completed_volume_expr():
    return func.coalesce(
        func.sum(
            case(
                (WorkoutSet.completed.is_(True), WorkoutSet.weight_kg * WorkoutSet.reps),
                else_=0,
            )
        ),
        0,
    )


def _flush_with_unique_invite_code(
    db: Session,
    apply_code: Callable[[str], None],
    error_message: str,
) -> None:
    for _ in range(5):
        apply_code(_generate_invite_code())
        try:
            with db.begin_nested():
                db.flush()
            return
        except IntegrityError as exc:
            constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
            if constraint == INVITE_CODE_CONSTRAINT:
                continue
            raise
    raise AppError(500, "INVITE_CODE_ERROR", error_message)


def _get_group_or_404(db: Session, group_id: UUID) -> CommunityGroup:
    group = db.get(CommunityGroup, group_id)
    if group is None:
        raise AppError(404, "GROUP_NOT_FOUND", "Grupo no encontrado")
    return group


def _get_membership(db: Session, group_id: UUID, user_id: UUID) -> CommunityGroupMember | None:
    return db.scalar(
        select(CommunityGroupMember).where(
            CommunityGroupMember.group_id == group_id,
            CommunityGroupMember.user_id == user_id,
        )
    )


def _require_membership(db: Session, group_id: UUID, user_id: UUID) -> CommunityGroupMember:
    membership = _get_membership(db, group_id, user_id)
    if membership is None:
        raise AppError(
            403,
            "NOT_GROUP_MEMBER",
            "Debes pertenecer al grupo para realizar esta acción",
        )
    return membership


def _require_admin(db: Session, group_id: UUID, user_id: UUID) -> CommunityGroupMember:
    membership = _require_membership(db, group_id, user_id)
    if membership.role != GroupRole.admin:
        raise AppError(
            403,
            "GROUP_ADMIN_REQUIRED",
            "Solo los administradores del grupo pueden realizar esta acción",
        )
    return membership


def _build_group_detail(
    db: Session, group: CommunityGroup, current_membership: CommunityGroupMember | None
) -> GroupDetailOut:
    rows = db.execute(
        select(CommunityGroupMember, User)
        .join(User, User.id == CommunityGroupMember.user_id)
        .where(CommunityGroupMember.group_id == group.id)
        .order_by(
            case((CommunityGroupMember.role == GroupRole.admin, 0), else_=1),
            CommunityGroupMember.joined_at.asc(),
        )
    ).all()

    members = [
        GroupMemberOut(
            user=_to_group_user(
                member_user.id,
                member_user.username,
                member_user.display_name,
                member_user.avatar_updated_at,
            ),
            role=member.role,
            joined_at=member.joined_at,
        )
        for member, member_user in rows
    ]

    is_member = current_membership is not None
    return GroupDetailOut(
        id=group.id,
        name=group.name,
        description=group.description,
        is_public=group.is_public,
        invite_code=group.invite_code if is_member else None,
        created_by=group.created_by,
        created_at=group.created_at,
        updated_at=group.updated_at,
        member_count=len(members),
        my_role=current_membership.role if current_membership is not None else None,
        members=members,
    )


def _join_membership(
    db: Session, group: CommunityGroup, user_id: UUID
) -> GroupDetailOut:
    existing = _get_membership(db, group.id, user_id)
    if existing is not None:
        raise AppError(409, "ALREADY_GROUP_MEMBER", "Ya perteneces a este grupo")

    membership = CommunityGroupMember(
        group_id=group.id,
        user_id=user_id,
        role=GroupRole.member,
    )
    db.add(membership)
    db.flush()
    db.refresh(membership)
    return _build_group_detail(db, group, membership)


def _current_week_bounds(week_offset: int = 0) -> tuple[datetime, datetime]:
    now = datetime.now(UTC)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    monday = today_start - timedelta(days=today_start.weekday())
    week_start = monday + timedelta(weeks=week_offset)
    week_end = week_start + timedelta(days=7)
    return week_start, week_end


def _fetch_feed_exercises(
    db: Session, workout_ids: list[UUID]
) -> dict[UUID, list[GroupFeedExerciseOut]]:
    result: dict[UUID, list[GroupFeedExerciseOut]] = defaultdict(list)
    if not workout_ids:
        return result

    completed_sets_expr = func.count(case((WorkoutSet.completed.is_(True), WorkoutSet.id)))
    max_weight_expr = func.coalesce(
        func.max(case((WorkoutSet.completed.is_(True), WorkoutSet.weight_kg), else_=None)),
        0,
    )

    rows = db.execute(
        select(
            WorkoutExercise.workout_id,
            Exercise.id.label("exercise_id"),
            Exercise.name.label("exercise_name"),
            MuscleGroup.id.label("mg_id"),
            MuscleGroup.name.label("mg_name"),
            completed_sets_expr.label("completed_sets"),
            _completed_volume_expr().label("total_volume_kg"),
            max_weight_expr.label("max_weight_kg"),
        )
        .join(Exercise, Exercise.id == WorkoutExercise.exercise_id)
        .join(MuscleGroup, MuscleGroup.id == Exercise.muscle_group_id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(WorkoutExercise.workout_id.in_(workout_ids))
        .group_by(WorkoutExercise.id, Exercise.id, MuscleGroup.id)
        .order_by(WorkoutExercise.workout_id, WorkoutExercise.position.asc())
    ).all()

    for row in rows:
        result[row.workout_id].append(
            GroupFeedExerciseOut(
                id=row.exercise_id,
                name=row.exercise_name,
                muscle_group=MuscleGroupOut(id=row.mg_id, name=row.mg_name),
                completed_sets=row.completed_sets,
                total_volume_kg=round(float(row.total_volume_kg), 2),
                max_weight_kg=float(row.max_weight_kg),
            )
        )
    return result


def create_group(db: Session, user_id: UUID, data: GroupCreateIn) -> GroupDetailOut:
    """Create a community group and add the creator as its initial admin."""
    group = CommunityGroup(
        name=data.name,
        description=data.description,
        is_public=data.is_public,
        invite_code="",
        created_by=user_id,
    )

    def _assign_new(code: str) -> None:
        group.invite_code = code
        db.add(group)

    _flush_with_unique_invite_code(
        db, _assign_new, "No se pudo generar un código de invitación"
    )

    admin_member = CommunityGroupMember(
        group_id=group.id,
        user_id=user_id,
        role=GroupRole.admin,
    )
    db.add(admin_member)
    db.flush()
    db.refresh(group)
    db.refresh(admin_member)
    return _build_group_detail(db, group, admin_member)


def list_groups(
    db: Session,
    user_id: UUID,
    scope: GroupListScope = "mine",
    query: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> GroupListResponse:
    """List groups the user belongs to or discoverable public groups."""
    filters = []
    if scope == "mine":
        my_group_ids = select(CommunityGroupMember.group_id).where(
            CommunityGroupMember.user_id == user_id
        )
        filters.append(CommunityGroup.id.in_(my_group_ids))
    else:
        filters.append(CommunityGroup.is_public.is_(True))

    if query and query.strip():
        filters.append(accent_insensitive_contains(CommunityGroup.name, query))

    total = db.scalar(select(func.count()).select_from(CommunityGroup).where(*filters)) or 0

    member_count_sq = (
        select(
            CommunityGroupMember.group_id.label("group_id"),
            func.count(CommunityGroupMember.user_id).label("member_count"),
        )
        .group_by(CommunityGroupMember.group_id)
        .subquery()
    )

    my_membership_sq = (
        select(
            CommunityGroupMember.group_id.label("group_id"),
            CommunityGroupMember.role.label("my_role"),
        )
        .where(CommunityGroupMember.user_id == user_id)
        .subquery()
    )

    rows = db.execute(
        select(
            CommunityGroup,
            func.coalesce(member_count_sq.c.member_count, 0).label("member_count"),
            my_membership_sq.c.my_role.label("my_role"),
        )
        .outerjoin(member_count_sq, member_count_sq.c.group_id == CommunityGroup.id)
        .outerjoin(my_membership_sq, my_membership_sq.c.group_id == CommunityGroup.id)
        .where(*filters)
        .order_by(CommunityGroup.created_at.desc(), CommunityGroup.name.asc())
        .limit(limit)
        .offset(offset)
    ).all()

    items = [
        GroupListItemOut(
            id=group.id,
            name=group.name,
            description=group.description,
            is_public=group.is_public,
            member_count=member_count,
            is_member=my_role is not None,
            my_role=my_role,
            invite_code=group.invite_code if my_role is not None else None,
            created_at=group.created_at,
        )
        for group, member_count, my_role in rows
    ]
    return GroupListResponse(items=items, total=total)


def get_group_detail(db: Session, user_id: UUID, group_id: UUID) -> GroupDetailOut:
    """Return group metadata and member list when accessible to the user."""
    group = _get_group_or_404(db, group_id)
    membership = _get_membership(db, group_id, user_id)
    if membership is None and not group.is_public:
        raise AppError(403, "GROUP_PRIVATE", "No tienes acceso a este grupo privado")
    return _build_group_detail(db, group, membership)


def update_group(
    db: Session, user_id: UUID, group_id: UUID, data: GroupUpdateIn
) -> GroupDetailOut:
    """Update group settings (admin only)."""
    group = _get_group_or_404(db, group_id)
    admin = _require_admin(db, group_id, user_id)

    fields = data.model_fields_set
    if "name" in fields:
        if data.name is None:
            raise AppError(
                422, "INVALID_GROUP_NAME", "El nombre del grupo no puede estar vacío", "name"
            )
        group.name = data.name
    if "description" in fields:
        group.description = data.description
    if "is_public" in fields and data.is_public is not None:
        group.is_public = data.is_public

    db.flush()
    db.refresh(group)
    return _build_group_detail(db, group, admin)


def regenerate_invite_code(db: Session, user_id: UUID, group_id: UUID) -> GroupDetailOut:
    """Rotate the group's invite code (admin only)."""
    group = _get_group_or_404(db, group_id)
    admin = _require_admin(db, group_id, user_id)

    def _assign(code: str) -> None:
        group.invite_code = code

    _flush_with_unique_invite_code(
        db, _assign, "No se pudo regenerar el código de invitación"
    )
    db.refresh(group)
    return _build_group_detail(db, group, admin)


def join_public_group(db: Session, user_id: UUID, group_id: UUID) -> GroupDetailOut:
    """Join a public group directly by its ID."""
    group = _get_group_or_404(db, group_id)
    if not group.is_public:
        raise AppError(
            403,
            "GROUP_PRIVATE",
            "Este grupo es privado, únete mediante código de invitación",
        )
    return _join_membership(db, group, user_id)


def join_group_by_code(db: Session, user_id: UUID, invite_code: str) -> GroupDetailOut:
    """Join a public or private group using its invite code."""
    group = db.scalar(select(CommunityGroup).where(CommunityGroup.invite_code == invite_code))
    if group is None:
        raise AppError(404, "INVALID_INVITE_CODE", "Código de invitación no válido", "invite_code")
    return _join_membership(db, group, user_id)


def leave_group(db: Session, user_id: UUID, group_id: UUID) -> None:
    """Leave a group, promoting the oldest member if needed or deleting an empty group."""
    group = _get_group_or_404(db, group_id)
    membership = _get_membership(db, group_id, user_id)
    if membership is None:
        raise AppError(404, "NOT_GROUP_MEMBER", "No perteneces a este grupo")

    was_admin = membership.role == GroupRole.admin
    db.delete(membership)
    db.flush()

    remaining = db.scalars(
        select(CommunityGroupMember)
        .where(CommunityGroupMember.group_id == group_id)
        .order_by(CommunityGroupMember.joined_at.asc())
    ).all()

    if not remaining:
        db.delete(group)
        db.flush()
        return

    if was_admin and not any(m.role == GroupRole.admin for m in remaining):
        remaining[0].role = GroupRole.admin
        db.flush()


def remove_member(db: Session, admin_user_id: UUID, group_id: UUID, target_user_id: UUID) -> None:
    """Remove another member from the group (admin only)."""
    _get_group_or_404(db, group_id)
    _require_admin(db, group_id, admin_user_id)

    if target_user_id == admin_user_id:
        raise AppError(
            400,
            "CANNOT_REMOVE_SELF",
            "Usa la opción de salir del grupo para abandonarlo",
        )

    target = _get_membership(db, group_id, target_user_id)
    if target is None:
        raise AppError(404, "MEMBER_NOT_FOUND", "El usuario no pertenece a este grupo")

    db.delete(target)
    db.flush()


def delete_group(db: Session, user_id: UUID, group_id: UUID) -> None:
    """Delete a group (admin only)."""
    group = _get_group_or_404(db, group_id)
    _require_admin(db, group_id, user_id)
    db.delete(group)
    db.flush()


def get_group_feed(
    db: Session, user_id: UUID, group_id: UUID, limit: int = 20, offset: int = 0
) -> GroupFeedResponse:
    """Return paginated finished workouts completed by members of the group."""
    _get_group_or_404(db, group_id)
    _require_membership(db, group_id, user_id)

    member_user_ids = select(CommunityGroupMember.user_id).where(
        CommunityGroupMember.group_id == group_id
    )
    base_filter = (
        Workout.user_id.in_(member_user_ids),
        Workout.status == WorkoutStatus.finished,
        Workout.finished_at.is_not(None),
    )

    total = db.scalar(select(func.count()).select_from(Workout).where(*base_filter)) or 0

    completed_sets_expr = func.count(case((WorkoutSet.completed.is_(True), WorkoutSet.id)))

    rows = db.execute(
        select(
            Workout.id.label("workout_id"),
            Workout.routine_name,
            Workout.started_at,
            Workout.finished_at,
            Workout.duration_seconds,
            User.id.label("user_id"),
            User.username,
            User.display_name,
            User.avatar_updated_at,
            func.count(func.distinct(WorkoutExercise.id)).label("exercise_count"),
            completed_sets_expr.label("completed_sets"),
            _completed_volume_expr().label("total_volume_kg"),
        )
        .join(User, User.id == Workout.user_id)
        .outerjoin(WorkoutExercise, WorkoutExercise.workout_id == Workout.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(*base_filter)
        .group_by(Workout.id, User.id)
        .order_by(Workout.finished_at.desc(), Workout.started_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    exercises_by_workout = _fetch_feed_exercises(db, [row.workout_id for row in rows])

    items = [
        GroupFeedWorkoutOut(
            workout_id=row.workout_id,
            user=_to_group_user(
                row.user_id, row.username, row.display_name, row.avatar_updated_at
            ),
            routine_name=row.routine_name,
            started_at=row.started_at,
            finished_at=row.finished_at,
            duration_seconds=row.duration_seconds or 0,
            exercise_count=row.exercise_count,
            completed_sets=row.completed_sets,
            total_volume_kg=round(float(row.total_volume_kg), 2),
            exercises=exercises_by_workout.get(row.workout_id, []),
        )
        for row in rows
    ]
    return GroupFeedResponse(items=items, total=total)


def get_group_weekly_ranking(
    db: Session, user_id: UUID, group_id: UUID, week_offset: int = 0
) -> GroupWeeklyRankingOut:
    """Return the Monday-to-Sunday weekly workout ranking for all group members."""
    _get_group_or_404(db, group_id)
    _require_membership(db, group_id, user_id)

    week_start, week_end = _current_week_bounds(week_offset)

    # Pre-aggregate per workout so duration_seconds and workout counts do not fan out across sets.
    workout_stats_sq = (
        select(
            Workout.id.label("workout_id"),
            Workout.user_id.label("user_id"),
            func.coalesce(Workout.duration_seconds, 0).label("duration_seconds"),
            _completed_volume_expr().label("volume_kg"),
        )
        .outerjoin(WorkoutExercise, WorkoutExercise.workout_id == Workout.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(
            Workout.status == WorkoutStatus.finished,
            Workout.finished_at.is_not(None),
            Workout.finished_at >= week_start,
            Workout.finished_at < week_end,
        )
        .group_by(Workout.id)
        .subquery()
    )

    workouts_count_expr = func.count(workout_stats_sq.c.workout_id)
    total_volume_expr = func.coalesce(func.sum(workout_stats_sq.c.volume_kg), 0)
    total_duration_expr = func.coalesce(func.sum(workout_stats_sq.c.duration_seconds), 0)

    rows = db.execute(
        select(
            User.id,
            User.username,
            User.display_name,
            User.avatar_updated_at,
            CommunityGroupMember.role,
            workouts_count_expr.label("workouts_count"),
            total_volume_expr.label("total_volume_kg"),
            total_duration_expr.label("total_duration_seconds"),
        )
        .join(User, User.id == CommunityGroupMember.user_id)
        .outerjoin(
            workout_stats_sq,
            workout_stats_sq.c.user_id == CommunityGroupMember.user_id,
        )
        .where(CommunityGroupMember.group_id == group_id)
        .group_by(
            User.id,
            CommunityGroupMember.role,
            CommunityGroupMember.joined_at,
        )
        .order_by(
            workouts_count_expr.desc(),
            total_volume_expr.desc(),
            total_duration_expr.desc(),
            CommunityGroupMember.joined_at.asc(),
            User.username.asc(),
        )
    ).all()

    items = [
        GroupRankingEntryOut(
            rank=position,
            user=_to_group_user(
                row.id, row.username, row.display_name, row.avatar_updated_at
            ),
            role=row.role,
            workouts_count=row.workouts_count,
            total_volume_kg=round(float(row.total_volume_kg), 2),
            total_duration_seconds=int(row.total_duration_seconds),
        )
        for position, row in enumerate(rows, start=1)
    ]

    return GroupWeeklyRankingOut(
        group_id=group_id,
        week_start=week_start.date(),
        week_end=(week_end - timedelta(days=1)).date(),
        items=items,
    )
