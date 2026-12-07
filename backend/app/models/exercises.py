from pydantic import BaseModel, ConfigDict


class MuscleGroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ExerciseSummary(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    equipment: str | None
    is_bodyweight: bool


class ExerciseDetail(ExerciseSummary):
    description: str | None


class ExerciseListResponse(BaseModel):
    items: list[ExerciseSummary]
    total: int
