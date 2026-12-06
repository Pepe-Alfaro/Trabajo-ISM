from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import AfterValidator
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.workouts import (
    ActiveWorkoutOut,
    PreviousSetOut,
    WorkoutFinishIn,
    WorkoutFinishOut,
    WorkoutStartIn,
    WorkoutStartOut,
)
from app.utils import workouts_service
from app.utils.auth_deps import CurrentUser

workouts_router = APIRouter(prefix="/workouts", tags=["workouts"])


def _validate_exercise_ids(raw: str) -> str:
    workouts_service.parse_exercise_ids(raw)
    return raw


@workouts_router.post("", response_model=WorkoutStartOut, status_code=status.HTTP_201_CREATED)
def start_workout(
    body: WorkoutStartIn,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutStartOut:
    return workouts_service.start_workout(db, current_user.id, body)


@workouts_router.get("/active", response_model=ActiveWorkoutOut)
def get_active_workout(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ActiveWorkoutOut:
    return workouts_service.get_active_workout(db, current_user.id)


@workouts_router.get("/previous", response_model=dict[int, list[PreviousSetOut]])
def get_previous_sets(
    exercise_ids: Annotated[
        str,
        Query(description="IDs de ejercicios separados por coma (máximo 50)"),
        AfterValidator(_validate_exercise_ids),
    ],
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> dict[int, list[PreviousSetOut]]:
    parsed_ids = workouts_service.parse_exercise_ids(exercise_ids)
    return workouts_service.get_previous_sets(db, current_user.id, parsed_ids)


@workouts_router.post("/{workout_id}/finish", response_model=WorkoutFinishOut)
def finish_workout(
    workout_id: UUID,
    body: WorkoutFinishIn,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutFinishOut:
    return workouts_service.finish_workout(db, current_user.id, workout_id, body)


@workouts_router.delete("/{workout_id}", status_code=status.HTTP_204_NO_CONTENT)
def discard_workout(
    workout_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    workouts_service.discard_workout(db, current_user.id, workout_id)
