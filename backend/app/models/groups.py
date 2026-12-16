from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, Field

from app.db.models.community_group_member import GroupRole
from app.models.exercises import MuscleGroupOut, collapse_spaces
from app.models.friends import UserCardOut

GroupName = Annotated[str, BeforeValidator(collapse_spaces), Field(min_length=2, max_length=60)]
FriendIds = Annotated[list[UUID], Field(max_length=100)]


class GroupCreateIn(BaseModel):
    name: GroupName
    friend_ids: FriendIds = []


class GroupUpdateIn(BaseModel):
    name: GroupName


class GroupInviteIn(BaseModel):
    friend_ids: Annotated[FriendIds, Field(min_length=1)]


class GroupMemberOut(BaseModel):
    user: UserCardOut
    role: GroupRole
    joined_at: datetime


class GroupSummaryOut(BaseModel):
    id: UUID
    name: str
    member_count: int
    my_role: GroupRole


class GroupDetailOut(GroupSummaryOut):
    created_at: datetime
    members: list[GroupMemberOut]


class GroupInviteOut(BaseModel):
    id: UUID
    group_id: UUID
    group_name: str
    member_count: int
    sender: UserCardOut
    created_at: datetime


class GroupCandidateOut(UserCardOut):
    invited: bool


class GroupFeedExerciseOut(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroupOut
    completed_sets: int
    total_volume_kg: float
    max_weight_kg: float


class GroupFeedWorkoutOut(BaseModel):
    workout_id: UUID
    user: UserCardOut
    routine_name: str | None
    finished_at: datetime
    duration_seconds: int
    completed_sets: int
    total_volume_kg: float
    exercises: list[GroupFeedExerciseOut]


class GroupFeedResponse(BaseModel):
    items: list[GroupFeedWorkoutOut]
    total: int


class GroupRankingEntryOut(BaseModel):
    rank: int
    user: UserCardOut
    workouts_count: int
    total_volume_kg: float
    total_duration_seconds: int


class GroupWeeklyRankingOut(BaseModel):
    week_start: date
    week_end: date
    has_previous: bool
    items: list[GroupRankingEntryOut]
