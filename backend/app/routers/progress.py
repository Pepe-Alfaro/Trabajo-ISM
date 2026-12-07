from fastapi import APIRouter

from app.core.deps import CurrentUser, DbSession
from app.models.progress import ExerciseProgressResponse, ProgressMuscleGroup
from app.utils.progress import get_exercise_progress, list_progress_exercises

router = APIRouter(prefix="/progress", tags=["progress"])


@router.get("/exercises")
def get_progress_exercises(
    db: DbSession, user: CurrentUser, q: str | None = None
) -> list[ProgressMuscleGroup]:
    return list_progress_exercises(db, user.id, q=q)


@router.get("/exercises/{exercise_id}")
def get_progress_for_exercise(
    exercise_id: int, db: DbSession, user: CurrentUser
) -> ExerciseProgressResponse:
    return get_exercise_progress(db, user.id, exercise_id)
