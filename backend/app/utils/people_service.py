from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, aliased

from app.core.errors import AppError
from app.db.base import (
    CommunityGroupMember,
    Exercise,
    Friendship,
    MuscleGroup,
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.exercises import MuscleGroupOut
from app.models.groups import GroupFeedResponse
from app.models.people import BestLiftOut, PersonProfileOut
from app.utils.friends_service import relation_for, relations_with, user_card
from app.utils.groups_service import week_bounds, workouts_page

BEST_LIFTS = 5
EVERYTHING = datetime.min.replace(tzinfo=UTC)


def _find_person(
    db: Session, viewer_id: UUID, person_id: UUID
) -> tuple[User, Friendship | None, datetime | None]:
    theirs, mine = aliased(CommunityGroupMember), aliased(CommunityGroupMember)
    shared_since = db.scalar(
        select(func.min(theirs.joined_at))
        .join(mine, mine.group_id == theirs.group_id)
        .where(theirs.user_id == person_id, mine.user_id == viewer_id)
    )
    friendship = relations_with(db, viewer_id, [person_id]).get(person_id)
    is_friend = relation_for(friendship, viewer_id) == "friend"
    person = db.get(User, person_id)
    if person is None or person_id == viewer_id or not (is_friend or shared_since):
        raise AppError(404, "PROFILE_NOT_FOUND", "No puedes ver este perfil")
    visible_since = EVERYTHING if is_friend and person.shares_workouts else shared_since
    return person, friendship, visible_since


def _visible_workouts(person_id: UUID, since: datetime):
    return (
        Workout.user_id == person_id,
        Workout.status == WorkoutStatus.finished,
        Workout.finished_at >= since,
    )


def _best_lifts(db: Session, person_id: UUID, since: datetime) -> list[BestLiftOut]:
    best = (
        select(WorkoutExercise.exercise_id, WorkoutSet.weight_kg, WorkoutSet.reps)
        .join(WorkoutExercise, WorkoutExercise.id == WorkoutSet.workout_exercise_id)
        .join(Workout, Workout.id == WorkoutExercise.workout_id)
        .where(
            *_visible_workouts(person_id, since),
            WorkoutSet.completed.is_(True),
            WorkoutSet.weight_kg > 0,
            WorkoutSet.reps > 0,
        )
        .ext(distinct_on(WorkoutExercise.exercise_id))
        .order_by(
            WorkoutExercise.exercise_id, WorkoutSet.weight_kg.desc(), WorkoutSet.reps.desc()
        )
        .subquery()
    )
    rows = db.execute(
        select(Exercise, MuscleGroup, best.c.weight_kg, best.c.reps)
        .join(best, best.c.exercise_id == Exercise.id)
        .join(MuscleGroup, MuscleGroup.id == Exercise.muscle_group_id)
        .order_by(best.c.weight_kg.desc(), best.c.reps.desc(), Exercise.name)
        .limit(BEST_LIFTS)
    ).all()
    return [
        BestLiftOut(
            exercise_id=exercise.id,
            name=exercise.name,
            muscle_group=MuscleGroupOut(id=muscle.id, name=muscle.name),
            weight_kg=float(weight),
            reps=reps,
        )
        for exercise, muscle, weight, reps in rows
    ]


def get_profile(db: Session, viewer_id: UUID, person_id: UUID) -> PersonProfileOut:
    person, friendship, since = _find_person(db, viewer_id, person_id)
    relation = relation_for(friendship, viewer_id)
    this_week, total = 0, 0
    if since is not None:
        monday, _ = week_bounds(0)
        this_week, total = db.execute(
            select(
                func.count().filter(Workout.finished_at >= monday),
                func.count(),
            ).where(*_visible_workouts(person_id, since))
        ).one()
    return PersonProfileOut(
        user=user_card(person),
        relation=relation,
        request_id=friendship.id if relation in ("sent", "received") else None,
        workouts_visible=since is not None,
        workouts_this_week=this_week,
        workouts_total=total,
        best_lifts=_best_lifts(db, person_id, since) if since is not None else [],
    )


def list_workouts(
    db: Session, viewer_id: UUID, person_id: UUID, limit: int, offset: int
) -> GroupFeedResponse:
    _, _, since = _find_person(db, viewer_id, person_id)
    if since is None:
        return GroupFeedResponse(items=[], total=0)
    return workouts_page(db, _visible_workouts(person_id, since), limit, offset)
