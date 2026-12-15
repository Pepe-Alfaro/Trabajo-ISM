from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.exercises import MuscleGroupOut


class HistoryWorkoutItem(BaseModel):
    id: UUID
    routine_name: str | None
    started_at: datetime
    duration_seconds: int
    exercise_count: int
    completed_sets: int
    total_volume_kg: float
    is_shared: bool


class HistoryListResponse(BaseModel):
    items: list[HistoryWorkoutItem]
    total: int


class SharedWithOut(BaseModel):
    user_id: UUID | None
    username: str


class HistorySetOut(BaseModel):
    set_number: int
    weight_kg: float
    reps: int
    completed: bool
    is_drop: bool = False


class HistoryExerciseBrief(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut


class HistoryExerciseDetail(BaseModel):
    position: int
    exercise: HistoryExerciseBrief
    sets: list[HistorySetOut]


class HistoryWorkoutDetail(BaseModel):
    id: UUID
    routine_name: str | None
    started_at: datetime
    finished_at: datetime
    duration_seconds: int
    shared_with: SharedWithOut | None
    exercises: list[HistoryExerciseDetail]
