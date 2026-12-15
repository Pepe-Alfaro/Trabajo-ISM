from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status

from app.core.deps import CurrentUser, DbSession
from app.models.social import (
    GroupCreateIn,
    GroupDetailOut,
    GroupFeedResponse,
    GroupJoinCodeIn,
    GroupListResponse,
    GroupListScope,
    GroupUpdateIn,
    GroupWeeklyRankingOut,
)
from app.utils import groups_service

social_router = APIRouter(prefix="/social", tags=["social"])


@social_router.get("/groups")
def list_groups(
    db: DbSession,
    user: CurrentUser,
    scope: Annotated[GroupListScope, Query()] = "mine",
    q: Annotated[str | None, Query(max_length=60)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> GroupListResponse:
    return groups_service.list_groups(
        db, user.id, scope=scope, query=q, limit=limit, offset=offset
    )


@social_router.post("/groups", status_code=status.HTTP_201_CREATED)
def create_group(body: GroupCreateIn, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.create_group(db, user.id, body)


@social_router.post("/groups/join")
def join_group_by_code(
    body: GroupJoinCodeIn, db: DbSession, user: CurrentUser
) -> GroupDetailOut:
    return groups_service.join_group_by_code(db, user.id, body.invite_code)


@social_router.post("/groups/{group_id}/join")
def join_public_group(group_id: UUID, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.join_public_group(db, user.id, group_id)


@social_router.get("/groups/{group_id}")
def get_group_detail(group_id: UUID, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.get_group_detail(db, user.id, group_id)


@social_router.patch("/groups/{group_id}")
def update_group(
    group_id: UUID, body: GroupUpdateIn, db: DbSession, user: CurrentUser
) -> GroupDetailOut:
    return groups_service.update_group(db, user.id, group_id, body)


@social_router.post("/groups/{group_id}/invite-code/regenerate")
def regenerate_invite_code(
    group_id: UUID, db: DbSession, user: CurrentUser
) -> GroupDetailOut:
    return groups_service.regenerate_invite_code(db, user.id, group_id)


@social_router.delete("/groups/{group_id}/members/me", status_code=status.HTTP_204_NO_CONTENT)
def leave_group(group_id: UUID, db: DbSession, user: CurrentUser) -> None:
    groups_service.leave_group(db, user.id, group_id)


@social_router.delete(
    "/groups/{group_id}/members/{member_user_id}", status_code=status.HTTP_204_NO_CONTENT
)
def remove_member(
    group_id: UUID, member_user_id: UUID, db: DbSession, user: CurrentUser
) -> None:
    groups_service.remove_member(db, user.id, group_id, member_user_id)


@social_router.delete("/groups/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: UUID, db: DbSession, user: CurrentUser) -> None:
    groups_service.delete_group(db, user.id, group_id)


@social_router.get("/groups/{group_id}/feed")
def get_group_feed(
    group_id: UUID,
    db: DbSession,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> GroupFeedResponse:
    return groups_service.get_group_feed(db, user.id, group_id, limit=limit, offset=offset)


@social_router.get("/groups/{group_id}/ranking")
def get_group_weekly_ranking(
    group_id: UUID,
    db: DbSession,
    user: CurrentUser,
    week_offset: Annotated[int, Query(ge=-52, le=0)] = 0,
) -> GroupWeeklyRankingOut:
    return groups_service.get_group_weekly_ranking(
        db, user.id, group_id, week_offset=week_offset
    )
