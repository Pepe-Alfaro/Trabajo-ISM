from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field


Equipment = Literal[
    "peso corporal",
    "barra",
    "mancuerna",
    "peso libre",
    "polea",
    "máquina",
    "multipower",
    "barra Z",
    "kettlebell",
    "disco",
    "banda elástica",
    "anillas",
    "TRX",
    "balón medicinal",
]
BODYWEIGHT_EQUIPMENT = {"peso corporal", "anillas", "TRX"}


def collapse_spaces(value: object) -> object:
    return " ".join(value.split()) if isinstance(value, str) else value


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
    is_custom: bool = False


class ExerciseCreate(BaseModel):
    name: Annotated[
        str, BeforeValidator(collapse_spaces), Field(min_length=2, max_length=80)
    ]
    muscle_group_id: int
    equipment: Equipment | None = None


class ExerciseDetail(ExerciseSummary):
    description: str | None


class ExerciseListResponse(BaseModel):
    items: list[ExerciseSummary]
    total: int
