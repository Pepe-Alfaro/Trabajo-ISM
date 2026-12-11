import math
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.db.models.training_request import RequestStatus
from app.models.workouts import MuscleGroupOut, WorkoutStartOut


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
    display_name: str | None = None
    avatar_url: str | None = None
    training: bool = False
    friend_relation: Literal["none", "friend", "sent", "received"] = "none"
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
    avatar_url: str | None = None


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


class LiveSetIn(BaseModel):
    weight_kg: float | None = Field(default=None, ge=0, le=9999.99)
    reps: int | None = Field(default=None, ge=0, le=999)
    completed: bool = False


class LiveExerciseIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    sets: list[LiveSetIn] = Field(default_factory=list, max_length=50)


class LiveProgressIn(BaseModel):
    exercises: list[LiveExerciseIn] = Field(default_factory=list, max_length=40)
    current_exercise: str | None = Field(default=None, max_length=120)
    completed_sets: int = Field(default=0, ge=0, le=999)
    total_sets: int = Field(default=0, ge=0, le=999)
    resting_until: datetime | None = None

    @field_validator("current_exercise")
    @classmethod
    def strip_exercise(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class PartnerProgressOut(BaseModel):
    workout_started_at: datetime
    exercises: list[LiveExerciseIn]
    current_exercise: str | None
    completed_sets: int
    total_sets: int
    resting_until: datetime | None
    updated_at: datetime | None


class SharedSessionOut(BaseModel):
    id: UUID
    partner: RequestUserOut
    started_at: datetime
    partner_status: Literal["training", "finished", "left"]
    partner_progress: PartnerProgressOut | None


class SharedSessionStatusOut(BaseModel):
    session: SharedSessionOut | None


class WorkoutInviteCreateIn(BaseModel):
    receiver_id: UUID


class WorkoutInviteOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: UUID
    from_user: RequestUserOut = Field(alias="from", serialization_alias="from")
    to_user: RequestUserOut = Field(alias="to", serialization_alias="to")
    routine_name: str | None
    exercise_count: int
    muscle_groups: list[str]
    status: RequestStatus
    created_at: datetime


class WorkoutInviteAcceptIn(BaseModel):
    discard_active: bool = False


class WorkoutInviteAcceptOut(BaseModel):
    workout: WorkoutStartOut
    shared_session_id: UUID
    partner: RequestUserOut


class PartnerCandidateOut(BaseModel):
    user_id: UUID
    username: str
    display_name: str | None
    avatar_url: str | None = None
    is_friend: bool = False
    sessions_together: int
    last_trained_at: datetime | None
