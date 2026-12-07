import math
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.db.models.training_request import RequestStatus
from app.models.workouts import MuscleGroupOut


class VisibilityIn(BaseModel):
    lat: float = Field(ge=-90.0, le=90.0)
    lon: float = Field(ge=-180.0, le=180.0)
    muscle_group_id: int | None = Field(default=None, ge=1)

    @field_validator("lat", "lon")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Coordenada inválida")
        return value


class VisibilityActiveOut(BaseModel):
    visible: Literal[True] = True
    muscle_group: MuscleGroupOut | None
    updated_at: datetime


class VisibilityInactiveOut(BaseModel):
    visible: Literal[False] = False


VisibilityOut = VisibilityActiveOut | VisibilityInactiveOut


class NearbyUserOut(BaseModel):
    user_id: UUID
    username: str
    distance_label: str
    muscle_group: MuscleGroupOut | None
    accepts_requests: bool
    request_status: Literal["sent", "received"] | None


class TrainingRequestCreateIn(BaseModel):
    receiver_id: UUID
    message: str | None = Field(default=None, max_length=200)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class RequestUserOut(BaseModel):
    user_id: UUID
    username: str


class TrainingRequestOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: UUID
    from_user: RequestUserOut = Field(alias="from", serialization_alias="from")
    to_user: RequestUserOut = Field(alias="to", serialization_alias="to")
    message: str | None
    status: RequestStatus
    created_at: datetime
    from_muscle_group: str | None = None
    distance_label: str | None = None


class TrainingRequestAcceptOut(BaseModel):
    request_id: UUID
    status: Literal["accepted"] = "accepted"
    shared_session_id: UUID
    partner: RequestUserOut


class TrainingRequestActionOut(BaseModel):
    status: Literal["rejected", "cancelled"]
