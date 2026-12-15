from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.models.workouts import MuscleGroupOut

FriendRelation = Literal["none", "friend", "sent", "received"]
FriendActivity = Literal["training", "visible", "offline"]


class UserCardOut(BaseModel):
    user_id: UUID
    username: str
    display_name: str | None
    avatar_url: str | None


class FriendOut(UserCardOut):
    activity: FriendActivity
    muscle_group: MuscleGroupOut | None
    sessions_together: int
    last_trained_at: datetime | None
    friends_since: datetime | None


class FriendRequestOut(BaseModel):
    id: UUID
    user: UserCardOut
    created_at: datetime


class FriendRequestsOut(BaseModel):
    received: list[FriendRequestOut]
    sent: list[FriendRequestOut]


class FriendRequestCreateIn(BaseModel):
    user_id: UUID


class FriendRequestResultOut(BaseModel):
    relation: FriendRelation
    request_id: UUID | None


class UserSearchOut(UserCardOut):
    relation: FriendRelation
    request_id: UUID | None
