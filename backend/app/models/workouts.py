from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class MuscleGroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ExerciseSummaryOut(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    is_bodyweight: bool


class PreviousSetOut(BaseModel):
    set_number: int
    weight_kg: float
    reps: int


class WorkoutStartIn(BaseModel):
    routine_id: UUID | None = None


class WorkoutStartExerciseOut(BaseModel):
    exercise: ExerciseSummaryOut
    position: int
    target_sets: int
    target_reps: int
    rest_seconds: int
    previous: list[PreviousSetOut]


class WorkoutStartOut(BaseModel):
    id: UUID
    routine_id: UUID | None
    routine_name: str | None
    started_at: datetime
    exercises: list[WorkoutStartExerciseOut]
