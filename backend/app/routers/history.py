from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from app.core.deps import CurrentUser, DbSession
from app.models.history import HistoryListResponse, HistoryWorkoutDetail
from app.utils.history import get_workout_detail, list_history

router = APIRouter(prefix="/history", tags=["history"])


@router.get("")
def get_history(
    db: DbSession,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> HistoryListResponse:
    return list_history(db, user.id, limit=limit, offset=offset)


@router.get("/{workout_id}")
def get_history_detail(
    workout_id: UUID, db: DbSession, user: CurrentUser
) -> HistoryWorkoutDetail:
    return get_workout_detail(db, user.id, workout_id)
