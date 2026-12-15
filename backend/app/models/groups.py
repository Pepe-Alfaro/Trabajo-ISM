from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.db.models.community_group_member import GroupRole
from app.models.exercises import MuscleGroupOut


def _strip_optional_text(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


def _strip_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


class GroupUserOut(BaseModel):
    id: UUID
    username: str
    display_name: str | None = None
    avatar_url: str | None = None


class GroupCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str | None = Field(default=None, max_length=300)
    is_public: bool = True

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> object:
        return _strip_optional_text(value)


class GroupUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    description: str | None = Field(default=None, max_length=300)
    is_public: bool | None = None

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> object:
        return _strip_optional_text(value)


class GroupJoinCodeIn(BaseModel):
    invite_code: str = Field(min_length=4, max_length=12)

    @field_validator("invite_code", mode="before")
    @classmethod
    def normalize_code(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().upper()
        return value


class GroupMemberOut(BaseModel):
    user: GroupUserOut
    role: GroupRole
    joined_at: datetime


class GroupListItemOut(BaseModel):
    id: UUID
    name: str
    description: str | None
    is_public: bool
    member_count: int
    is_member: bool
    my_role: GroupRole | None
    invite_code: str | None
    created_at: datetime


class GroupListResponse(BaseModel):
    items: list[GroupListItemOut]
    total: int


class GroupDetailOut(BaseModel):
    id: UUID
    name: str
    description: str | None
    is_public: bool
    invite_code: str | None
    created_by: UUID | None
    created_at: datetime
    updated_at: datetime
    member_count: int
    my_role: GroupRole | None
    members: list[GroupMemberOut]


class GroupFeedExerciseOut(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    completed_sets: int
    total_volume_kg: float
    max_weight_kg: float


class GroupFeedWorkoutOut(BaseModel):
    workout_id: UUID
    user: GroupUserOut
    routine_name: str | None
    started_at: datetime
    finished_at: datetime
    duration_seconds: int
    exercise_count: int
    completed_sets: int
    total_volume_kg: float
    exercises: list[GroupFeedExerciseOut]


class GroupFeedResponse(BaseModel):
    items: list[GroupFeedWorkoutOut]
    total: int


class GroupRankingEntryOut(BaseModel):
    rank: int
    user: GroupUserOut
    role: GroupRole
    workouts_count: int
    total_volume_kg: float
    total_duration_seconds: int


class GroupWeeklyRankingOut(BaseModel):
    group_id: UUID
    week_start: date
    week_end: date
    items: list[GroupRankingEntryOut]


GroupListScope = Literal["mine", "discover"]
