from collections import defaultdict
from datetime import UTC, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import case, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import (
    CommunityGroup,
    CommunityGroupInvite,
    CommunityGroupMember,
    CommunityGroupMessage,
    Exercise,
    GroupRole,
    MuscleGroup,
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.exercises import MuscleGroupOut
from app.models.groups import (
    GroupCandidateOut,
    GroupCreateIn,
    GroupDetailOut,
    GroupFeedExerciseOut,
    GroupFeedResponse,
    GroupFeedWorkoutOut,
    GroupInviteOut,
    GroupLastMessageOut,
    GroupListItemOut,
    GroupMemberOut,
    GroupRankingEntryOut,
    GroupUpdateIn,
    GroupWeeklyRankingOut,
)
from app.utils.friends_service import friend_ids, user_card

LOCAL_TIMEZONE = ZoneInfo("Europe/Madrid")


def _group_not_found() -> AppError:
    return AppError(404, "GROUP_NOT_FOUND", "Grupo no encontrado")


def _invite_not_found() -> AppError:
    return AppError(404, "GROUP_INVITE_NOT_FOUND", "La invitación ya no está disponible")


def _lock_group(db: Session, group_id: UUID) -> CommunityGroup | None:
    return db.scalar(
        select(CommunityGroup).where(CommunityGroup.id == group_id).with_for_update()
    )


def get_membership(
    db: Session, group_id: UUID, user_id: UUID
) -> tuple[CommunityGroup, CommunityGroupMember]:
    row = db.execute(
        select(CommunityGroup, CommunityGroupMember)
        .join(CommunityGroupMember, CommunityGroupMember.group_id == CommunityGroup.id)
        .where(CommunityGroup.id == group_id, CommunityGroupMember.user_id == user_id)
    ).one_or_none()
    if row is None:
        raise _group_not_found()
    return row[0], row[1]


def _require_admin(db: Session, group_id: UUID, user_id: UUID) -> CommunityGroup:
    group, membership = get_membership(db, group_id, user_id)
    if membership.role != GroupRole.admin:
        raise AppError(403, "GROUP_ADMIN_REQUIRED", "Solo puede hacerlo quien administra el grupo")
    return group


def _member_counts():
    return (
        select(
            CommunityGroupMember.group_id,
            func.count().label("member_count"),
        )
        .group_by(CommunityGroupMember.group_id)
        .subquery()
    )


def list_groups(db: Session, user_id: UUID) -> list[GroupListItemOut]:
    counts = _member_counts()
    visible = (
        select(CommunityGroupMessage.id, CommunityGroupMessage.group_id)
        .join(
            CommunityGroupMember,
            (CommunityGroupMember.group_id == CommunityGroupMessage.group_id)
            & (CommunityGroupMember.user_id == user_id),
        )
        .where(CommunityGroupMessage.created_at >= CommunityGroupMember.joined_at)
    )
    unread = (
        visible.with_only_columns(CommunityGroupMessage.group_id, func.count().label("unread"))
        .where(
            CommunityGroupMessage.user_id != user_id,
            CommunityGroupMessage.id > CommunityGroupMember.last_read_id,
        )
        .group_by(CommunityGroupMessage.group_id)
        .subquery()
    )
    newest = (
        visible.with_only_columns(
            CommunityGroupMessage.group_id, func.max(CommunityGroupMessage.id).label("message_id")
        )
        .group_by(CommunityGroupMessage.group_id)
        .subquery()
    )
    rows = db.execute(
        select(
            CommunityGroup,
            CommunityGroupMember.role,
            counts.c.member_count,
            func.coalesce(unread.c.unread, 0),
            CommunityGroupMessage,
            User,
        )
        .join(CommunityGroupMember, CommunityGroupMember.group_id == CommunityGroup.id)
        .join(counts, counts.c.group_id == CommunityGroup.id)
        .outerjoin(unread, unread.c.group_id == CommunityGroup.id)
        .outerjoin(newest, newest.c.group_id == CommunityGroup.id)
        .outerjoin(CommunityGroupMessage, CommunityGroupMessage.id == newest.c.message_id)
        .outerjoin(User, User.id == CommunityGroupMessage.user_id)
        .where(CommunityGroupMember.user_id == user_id)
        .order_by(
            CommunityGroupMessage.created_at.desc().nulls_last(),
            func.lower(CommunityGroup.name),
            CommunityGroup.id,
        )
    ).all()
    return [
        GroupListItemOut(
            id=group.id,
            name=group.name,
            member_count=member_count,
            my_role=role,
            unread_count=unread_count,
            last_message=GroupLastMessageOut(
                user=user_card(sender), text=message.text, created_at=message.created_at
            )
            if message is not None
            else None,
        )
        for group, role, member_count, unread_count, message, sender in rows
    ]


def get_group_detail(db: Session, user_id: UUID, group_id: UUID) -> GroupDetailOut:
    group, membership = get_membership(db, group_id, user_id)
    rows = db.execute(
        select(CommunityGroupMember, User)
        .join(User, User.id == CommunityGroupMember.user_id)
        .where(CommunityGroupMember.group_id == group_id)
        .order_by(
            case((CommunityGroupMember.role == GroupRole.admin, 0), else_=1),
            CommunityGroupMember.joined_at,
            User.username,
        )
    ).all()
    return GroupDetailOut(
        id=group.id,
        name=group.name,
        member_count=len(rows),
        my_role=membership.role,
        created_at=group.created_at,
        members=[
            GroupMemberOut(user=user_card(user), role=member.role, joined_at=member.joined_at)
            for member, user in rows
        ],
    )


def create_group(db: Session, user_id: UUID, data: GroupCreateIn) -> GroupDetailOut:
    group = CommunityGroup(name=data.name)
    db.add(group)
    db.flush()
    db.add(CommunityGroupMember(group_id=group.id, user_id=user_id, role=GroupRole.admin))
    db.flush()
    if data.friend_ids:
        invite_friends(db, user_id, group.id, data.friend_ids)
    return get_group_detail(db, user_id, group.id)


def update_group(
    db: Session, user_id: UUID, group_id: UUID, data: GroupUpdateIn
) -> GroupDetailOut:
    group = _require_admin(db, group_id, user_id)
    group.name = data.name
    db.flush()
    return get_group_detail(db, user_id, group_id)


def delete_group(db: Session, user_id: UUID, group_id: UUID) -> None:
    db.delete(_require_admin(db, group_id, user_id))
    db.flush()


def list_candidates(db: Session, user_id: UUID, group_id: UUID) -> list[GroupCandidateOut]:
    get_membership(db, group_id, user_id)
    members = select(CommunityGroupMember.user_id).where(CommunityGroupMember.group_id == group_id)
    invited = set(
        db.scalars(
            select(CommunityGroupInvite.receiver_id).where(
                CommunityGroupInvite.group_id == group_id
            )
        )
    )
    users = db.scalars(
        select(User)
        .where(User.id.in_(friend_ids(db, user_id)), User.id.not_in(members))
        .order_by(func.lower(func.coalesce(User.display_name, User.username)), User.id)
    )
    return [
        GroupCandidateOut(**user_card(user).model_dump(), invited=user.id in invited)
        for user in users
    ]


def invite_friends(
    db: Session, user_id: UUID, group_id: UUID, receiver_ids: list[UUID]
) -> None:
    _lock_group(db, group_id)
    get_membership(db, group_id, user_id)
    if not set(receiver_ids) <= set(friend_ids(db, user_id)):
        raise AppError(403, "NOT_FRIENDS", "Solo puedes invitar a tus amigos")
    members = set(
        db.scalars(
            select(CommunityGroupMember.user_id).where(CommunityGroupMember.group_id == group_id)
        )
    )
    pending = set(receiver_ids) - members
    if not pending:
        return
    db.execute(
        insert(CommunityGroupInvite)
        .values(
            [
                {"group_id": group_id, "sender_id": user_id, "receiver_id": receiver_id}
                for receiver_id in pending
            ]
        )
        .on_conflict_do_nothing(index_elements=["group_id", "receiver_id"])
    )


def list_invites(db: Session, user_id: UUID) -> list[GroupInviteOut]:
    counts = _member_counts()
    rows = db.execute(
        select(CommunityGroupInvite, CommunityGroup.name, User, counts.c.member_count)
        .join(CommunityGroup, CommunityGroup.id == CommunityGroupInvite.group_id)
        .join(User, User.id == CommunityGroupInvite.sender_id)
        .join(counts, counts.c.group_id == CommunityGroupInvite.group_id)
        .where(CommunityGroupInvite.receiver_id == user_id)
        .order_by(CommunityGroupInvite.created_at.desc(), CommunityGroupInvite.id)
    ).all()
    return [
        GroupInviteOut(
            id=invite.id,
            group_id=invite.group_id,
            group_name=group_name,
            member_count=member_count,
            sender=user_card(sender),
            created_at=invite.created_at,
        )
        for invite, group_name, sender, member_count in rows
    ]


def _take_invite(db: Session, user_id: UUID, invite_id: UUID) -> UUID:
    group_id = db.scalar(
        select(CommunityGroupInvite.group_id).where(CommunityGroupInvite.id == invite_id)
    )
    if group_id is None or _lock_group(db, group_id) is None:
        raise _invite_not_found()
    taken = db.scalar(
        delete(CommunityGroupInvite)
        .where(CommunityGroupInvite.id == invite_id, CommunityGroupInvite.receiver_id == user_id)
        .returning(CommunityGroupInvite.id)
    )
    if taken is None:
        raise _invite_not_found()
    return group_id


def accept_invite(db: Session, user_id: UUID, invite_id: UUID) -> GroupDetailOut:
    group_id = _take_invite(db, user_id, invite_id)
    db.add(CommunityGroupMember(group_id=group_id, user_id=user_id, role=GroupRole.member))
    db.flush()
    return get_group_detail(db, user_id, group_id)


def reject_invite(db: Session, user_id: UUID, invite_id: UUID) -> None:
    _take_invite(db, user_id, invite_id)


def _drop_member(db: Session, group: CommunityGroup, user_id: UUID) -> None:
    db.execute(
        delete(CommunityGroupMember).where(
            CommunityGroupMember.group_id == group.id, CommunityGroupMember.user_id == user_id
        )
    )
    db.execute(
        delete(CommunityGroupInvite).where(
            CommunityGroupInvite.group_id == group.id, CommunityGroupInvite.sender_id == user_id
        )
    )
    remaining = db.scalars(
        select(CommunityGroupMember)
        .where(CommunityGroupMember.group_id == group.id)
        .order_by(CommunityGroupMember.joined_at, CommunityGroupMember.user_id)
    ).all()
    if not remaining:
        db.delete(group)
    elif all(member.role != GroupRole.admin for member in remaining):
        remaining[0].role = GroupRole.admin
    db.flush()


def leave_group(db: Session, user_id: UUID, group_id: UUID) -> None:
    group = _lock_group(db, group_id)
    get_membership(db, group_id, user_id)
    _drop_member(db, group, user_id)


def remove_member(db: Session, admin_id: UUID, group_id: UUID, member_id: UUID) -> None:
    _lock_group(db, group_id)
    group = _require_admin(db, group_id, admin_id)
    if member_id == admin_id:
        raise AppError(400, "CANNOT_REMOVE_SELF", "Para irte, usa la opción de salir del grupo")
    if db.get(CommunityGroupMember, (group_id, member_id)) is None:
        raise AppError(404, "MEMBER_NOT_FOUND", "Esa persona no está en el grupo")
    _drop_member(db, group, member_id)


def on_user_deleted(db: Session, user_id: UUID) -> None:
    groups = db.scalars(
        select(CommunityGroup)
        .join(CommunityGroupMember, CommunityGroupMember.group_id == CommunityGroup.id)
        .where(CommunityGroupMember.user_id == user_id)
        .order_by(CommunityGroup.id)
        .with_for_update(of=CommunityGroup)
    ).all()
    for group in groups:
        _drop_member(db, group, user_id)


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


def workouts_page(db: Session, filters: tuple, limit: int, offset: int) -> GroupFeedResponse:
    total = db.scalar(select(func.count()).select_from(Workout).where(*filters)) or 0
    completed_sets_expr = func.count(case((WorkoutSet.completed.is_(True), WorkoutSet.id)))

    rows = db.execute(
        select(
            Workout.id.label("workout_id"),
            Workout.routine_name,
            Workout.finished_at,
            Workout.duration_seconds,
            User,
            completed_sets_expr.label("completed_sets"),
            _completed_volume_expr().label("total_volume_kg"),
        )
        .join(User, User.id == Workout.user_id)
        .outerjoin(WorkoutExercise, WorkoutExercise.workout_id == Workout.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(*filters)
        .group_by(Workout.id, User.id)
        .order_by(Workout.finished_at.desc(), Workout.id)
        .limit(limit)
        .offset(offset)
    ).all()

    exercises_by_workout = _fetch_feed_exercises(db, [row.workout_id for row in rows])

    items = [
        GroupFeedWorkoutOut(
            workout_id=row.workout_id,
            user=user_card(row.User),
            routine_name=row.routine_name,
            finished_at=row.finished_at,
            duration_seconds=row.duration_seconds or 0,
            completed_sets=row.completed_sets,
            total_volume_kg=round(float(row.total_volume_kg), 2),
            exercises=exercises_by_workout.get(row.workout_id, []),
        )
        for row in rows
    ]
    return GroupFeedResponse(items=items, total=total)


def get_group_feed(
    db: Session, user_id: UUID, group_id: UUID, limit: int = 20, offset: int = 0
) -> GroupFeedResponse:
    get_membership(db, group_id, user_id)
    in_group = (
        select(CommunityGroupMember.user_id)
        .where(
            CommunityGroupMember.group_id == group_id,
            CommunityGroupMember.user_id == Workout.user_id,
            CommunityGroupMember.joined_at <= Workout.finished_at,
        )
        .exists()
    )
    filters = (Workout.status == WorkoutStatus.finished, in_group)
    return workouts_page(db, filters, limit, offset)


def week_bounds(week_offset: int) -> tuple[datetime, datetime]:
    today = datetime.now(LOCAL_TIMEZONE).date()
    monday = today - timedelta(days=today.weekday()) + timedelta(weeks=week_offset)
    return (
        datetime.combine(monday, time(), LOCAL_TIMEZONE),
        datetime.combine(monday + timedelta(days=7), time(), LOCAL_TIMEZONE),
    )


def get_group_weekly_ranking(
    db: Session, user_id: UUID, group_id: UUID, week_offset: int = 0
) -> GroupWeeklyRankingOut:
    group, _ = get_membership(db, group_id, user_id)
    week_start, week_end = week_bounds(week_offset)

    stats = (
        select(
            Workout.id.label("workout_id"),
            Workout.user_id.label("user_id"),
            func.coalesce(Workout.duration_seconds, 0).label("duration_seconds"),
            _completed_volume_expr().label("volume_kg"),
        )
        .join(CommunityGroupMember, CommunityGroupMember.user_id == Workout.user_id)
        .outerjoin(WorkoutExercise, WorkoutExercise.workout_id == Workout.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(
            CommunityGroupMember.group_id == group_id,
            Workout.status == WorkoutStatus.finished,
            Workout.finished_at >= CommunityGroupMember.joined_at,
            Workout.finished_at >= week_start.astimezone(UTC),
            Workout.finished_at < week_end.astimezone(UTC),
        )
        .group_by(Workout.id)
        .subquery()
    )
    workouts_count = func.count(stats.c.workout_id)
    rows = db.execute(
        select(
            User,
            func.rank().over(order_by=workouts_count.desc()).label("rank"),
            workouts_count.label("workouts_count"),
            func.coalesce(func.sum(stats.c.volume_kg), 0).label("total_volume_kg"),
            func.coalesce(func.sum(stats.c.duration_seconds), 0).label("total_duration_seconds"),
        )
        .join(CommunityGroupMember, CommunityGroupMember.user_id == User.id)
        .outerjoin(stats, stats.c.user_id == User.id)
        .where(CommunityGroupMember.group_id == group_id)
        .group_by(User.id)
        .order_by(
            workouts_count.desc(),
            func.lower(func.coalesce(User.display_name, User.username)),
            User.id,
        )
    ).all()

    return GroupWeeklyRankingOut(
        week_start=week_start.date(),
        week_end=week_end.date() - timedelta(days=1),
        has_previous=group.created_at < week_start,
        items=[
            GroupRankingEntryOut(
                rank=row.rank,
                user=user_card(row.User),
                workouts_count=row.workouts_count,
                total_volume_kg=round(float(row.total_volume_kg), 2),
                total_duration_seconds=int(row.total_duration_seconds),
            )
            for row in rows
        ],
    )
