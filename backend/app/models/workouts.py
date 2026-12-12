from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class MuscleGroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ExerciseSummaryOut(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    is_bodyweight: bool
    equipment: str | None = None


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


class ActiveWorkoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    routine_id: UUID | None
    routine_name: str | None
    started_at: datetime


class WorkoutFinishSetIn(BaseModel):
    set_number: int = Field(ge=1, le=32767)
    weight_kg: Decimal | None = Field(default=None, ge=0, le=Decimal("9999.99"))
    reps: int | None = Field(default=None, ge=0, le=32767)
    completed: bool
    is_drop: bool = False

    @model_validator(mode="after")
    def validate_completed_set(self) -> "WorkoutFinishSetIn":
        if self.completed:
            if self.weight_kg is None:
                raise ValueError("El peso es obligatorio en series completadas")
            if self.reps is None or self.reps < 1:
                raise ValueError("Las repeticiones deben ser mayores que 0 en series completadas")
        return self


class WorkoutFinishExerciseIn(BaseModel):
    exercise_id: int = Field(ge=1)
    position: int = Field(ge=0, le=32767)
    rest_seconds: int = Field(default=90, ge=0, le=32767)
    sets: list[WorkoutFinishSetIn]

    @field_validator("sets")
    @classmethod
    def unique_set_numbers(cls, sets: list[WorkoutFinishSetIn]) -> list[WorkoutFinishSetIn]:
        seen: set[int] = set()
        for item in sets:
            if item.set_number in seen:
                raise ValueError(f"Número de serie duplicado: {item.set_number}")
            seen.add(item.set_number)
        return sets


class WorkoutFinishIn(BaseModel):
    finished_at: datetime
    exercises: list[WorkoutFinishExerciseIn]

    @field_validator("finished_at")
    @classmethod
    def normalize_finished_at_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


class PersonalRecordOut(BaseModel):
    exercise_id: int
    exercise_name: str
    weight_kg: float
    reps: int


class WorkoutFinishOut(BaseModel):
    id: UUID
    duration_seconds: int
    exercise_count: int
    completed_sets: int
    total_volume_kg: float
    is_shared: bool
    records: list[PersonalRecordOut] = []
