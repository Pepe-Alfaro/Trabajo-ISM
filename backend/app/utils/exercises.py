from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.base import Exercise, MuscleGroup
from app.models.exercises import (
    ExerciseDetail,
    ExerciseListResponse,
    ExerciseSummary,
    MuscleGroupOut,
)
from app.utils.search import accent_insensitive_contains


def list_muscle_groups(db: Session) -> list[MuscleGroupOut]:
    """Return all muscle groups ordered by id."""
    rows = db.scalars(select(MuscleGroup).order_by(MuscleGroup.id.asc())).all()
    return [MuscleGroupOut.model_validate(row) for row in rows]


def search_exercises(
    db: Session,
    *,
    q: str | None = None,
    muscle_group_id: int | None = None,
    limit: int = 50,
    offset: int = 0,
) -> ExerciseListResponse:
    """Search exercises by optional query and muscle group with pagination."""
    filters = []
    if q is not None and q.strip():
        filters.append(accent_insensitive_contains(Exercise.name, q))
    if muscle_group_id is not None:
        filters.append(Exercise.muscle_group_id == muscle_group_id)

    total = db.scalar(select(func.count()).select_from(Exercise).where(*filters)) or 0

    stmt = (
        select(Exercise, MuscleGroup)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(*filters)
        .order_by(Exercise.name.asc(), Exercise.id.asc())
        .limit(limit)
        .offset(offset)
    )
    rows = db.execute(stmt).all()
    items = [
        ExerciseSummary(
            id=exercise.id,
            name=exercise.name,
            muscle_group=MuscleGroupOut.model_validate(muscle_group),
            equipment=exercise.equipment,
            is_bodyweight=exercise.is_bodyweight,
        )
        for exercise, muscle_group in rows
    ]
    return ExerciseListResponse(items=items, total=total)


def get_exercise_detail(db: Session, exercise_id: int) -> ExerciseDetail:
    """Return full details for a single exercise or raise 404."""
    row = db.execute(
        select(Exercise, MuscleGroup)
        .join(MuscleGroup, Exercise.muscle_group_id == MuscleGroup.id)
        .where(Exercise.id == exercise_id)
    ).first()
    if row is None:
        raise AppError(404, "EXERCISE_NOT_FOUND", "Ejercicio no encontrado")
    exercise, muscle_group = row
    return ExerciseDetail(
        id=exercise.id,
        name=exercise.name,
        description=exercise.description,
        muscle_group=MuscleGroupOut.model_validate(muscle_group),
        equipment=exercise.equipment,
        is_bodyweight=exercise.is_bodyweight,
    )


def get_exercises_by_ids(db: Session, ids: Sequence[int]) -> dict[int, Exercise]:
    """Return a mapping of exercise_id to Exercise for the requested IDs."""
    unique_ids = set(ids)
    if not unique_ids:
        return {}
    exercises = db.scalars(select(Exercise).where(Exercise.id.in_(unique_ids))).all()
    return {exercise.id: exercise for exercise in exercises}
