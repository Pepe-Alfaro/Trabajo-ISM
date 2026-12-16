from typing import Annotated

from fastapi import APIRouter, Query

from app.core.deps import CurrentUser, DbSession
from app.models.exercises import (
    ExerciseCreate,
    ExerciseDetail,
    ExerciseListResponse,
    ExerciseSummary,
    MuscleGroupOut,
)
from app.utils.exercises import (
    create_custom_exercise,
    get_exercise_detail,
    list_muscle_groups,
    search_exercises,
)

router = APIRouter(tags=["exercises"])


@router.get("/muscle-groups")
def get_muscle_groups(db: DbSession, _: CurrentUser) -> list[MuscleGroupOut]:
    return list_muscle_groups(db)


@router.get("/exercises")
def get_exercises(
    db: DbSession,
    user: CurrentUser,
    q: str | None = None,
    muscle_group_id: int | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ExerciseListResponse:
    return search_exercises(
        db,
        user.id,
        q=q,
        muscle_group_id=muscle_group_id,
        limit=limit,
        offset=offset,
    )


@router.post("/exercises", status_code=201)
def create_exercise(body: ExerciseCreate, db: DbSession, user: CurrentUser) -> ExerciseSummary:
    return create_custom_exercise(db, user.id, body)


@router.get("/exercises/{exercise_id}")
def get_exercise(exercise_id: int, db: DbSession, user: CurrentUser) -> ExerciseDetail:
    return get_exercise_detail(db, user.id, exercise_id)
