from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.exercises import MuscleGroupOut


class RoutineExerciseInput(BaseModel):
    exercise_id: int
    sets: int = Field(default=3, ge=1, le=20)
    reps: int = Field(default=10, ge=1, le=100)
    rest_seconds: int = Field(default=90, ge=0, le=900)


class RoutineUpsert(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    exercises: list[RoutineExerciseInput]

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class RoutineListItem(BaseModel):
    id: UUID
    name: str
    exercise_count: int
    muscle_groups: list[str]
    updated_at: datetime


class RoutineExerciseSummary(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    is_bodyweight: bool


class RoutineExerciseOut(BaseModel):
    id: UUID
    position: int
    sets: int
    reps: int
    rest_seconds: int
    exercise: RoutineExerciseSummary


class RoutineDetail(BaseModel):
    id: UUID
    name: str
    created_at: datetime
    updated_at: datetime
    exercises: list[RoutineExerciseOut]


class RoutineWorkoutExercise(BaseModel):
    position: int
    sets: int
    reps: int
    rest_seconds: int
    exercise_id: int
    exercise_name: str
    muscle_group: MuscleGroupOut
    is_bodyweight: bool
    equipment: str | None = None


class RoutineForWorkout(BaseModel):
    id: UUID
    name: str
    exercises: list[RoutineWorkoutExercise]
