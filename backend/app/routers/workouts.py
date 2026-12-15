from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.workouts import WorkoutStartIn, WorkoutStartOut
from app.utils import workouts_service
from app.utils.auth_deps import CurrentUser

workouts_router = APIRouter(prefix="/workouts", tags=["workouts"])


@workouts_router.post("", response_model=WorkoutStartOut, status_code=status.HTTP_201_CREATED)
def start_workout(
    body: WorkoutStartIn,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutStartOut:
    return workouts_service.start_workout(db, current_user.id, body)
