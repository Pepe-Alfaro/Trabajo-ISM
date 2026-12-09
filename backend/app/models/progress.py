from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.exercises import MuscleGroupOut


class ProgressExerciseItem(BaseModel):
    id: int
    name: str
    sessions: int
    last_done_at: datetime


class ProgressMuscleGroup(BaseModel):
    muscle_group: MuscleGroupOut
    exercises: list[ProgressExerciseItem]


class ProgressExerciseBrief(BaseModel):
    id: int
    name: str


class ProgressPoint(BaseModel):
    workout_id: UUID
    date: date
    max_weight_kg: float
    best_set_weight_kg: float
    best_set_reps: int
    estimated_1rm_kg: float
    volume_kg: float


class ExerciseProgressResponse(BaseModel):
    exercise: ProgressExerciseBrief
    points: list[ProgressPoint]
    best_kg: float | None
    last_kg: float | None
    has_weight_data: bool
