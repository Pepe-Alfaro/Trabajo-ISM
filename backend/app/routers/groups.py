from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status

from app.core.deps import CurrentUser, DbSession
from app.models.groups import (
    GroupCandidateOut,
    GroupCreateIn,
    GroupDetailOut,
    GroupFeedResponse,
    GroupInviteIn,
    GroupInviteOut,
    GroupSummaryOut,
    GroupUpdateIn,
    GroupWeeklyRankingOut,
)
from app.utils import groups_service

groups_router = APIRouter(prefix="/groups")


@groups_router.get("")
def list_groups(db: DbSession, user: CurrentUser) -> list[GroupSummaryOut]:
    return groups_service.list_groups(db, user.id)


@groups_router.post("", status_code=status.HTTP_201_CREATED)
def create_group(body: GroupCreateIn, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.create_group(db, user.id, body)


@groups_router.get("/invites")
def list_invites(db: DbSession, user: CurrentUser) -> list[GroupInviteOut]:
    return groups_service.list_invites(db, user.id)


@groups_router.post("/invites/{invite_id}/accept")
def accept_invite(invite_id: UUID, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.accept_invite(db, user.id, invite_id)


@groups_router.post("/invites/{invite_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
def reject_invite(invite_id: UUID, db: DbSession, user: CurrentUser) -> None:
    groups_service.reject_invite(db, user.id, invite_id)


@groups_router.get("/{group_id}")
def get_group_detail(group_id: UUID, db: DbSession, user: CurrentUser) -> GroupDetailOut:
    return groups_service.get_group_detail(db, user.id, group_id)


@groups_router.patch("/{group_id}")
def update_group(
    group_id: UUID, body: GroupUpdateIn, db: DbSession, user: CurrentUser
) -> GroupDetailOut:
    return groups_service.update_group(db, user.id, group_id, body)


@groups_router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: UUID, db: DbSession, user: CurrentUser) -> None:
    groups_service.delete_group(db, user.id, group_id)


@groups_router.get("/{group_id}/candidates")
def list_candidates(
    group_id: UUID, db: DbSession, user: CurrentUser
) -> list[GroupCandidateOut]:
    return groups_service.list_candidates(db, user.id, group_id)


@groups_router.post("/{group_id}/invites", status_code=status.HTTP_204_NO_CONTENT)
def invite_friends(
    group_id: UUID, body: GroupInviteIn, db: DbSession, user: CurrentUser
) -> None:
    groups_service.invite_friends(db, user.id, group_id, body.friend_ids)


@groups_router.delete("/{group_id}/members/me", status_code=status.HTTP_204_NO_CONTENT)
def leave_group(group_id: UUID, db: DbSession, user: CurrentUser) -> None:
    groups_service.leave_group(db, user.id, group_id)


@groups_router.delete(
    "/{group_id}/members/{member_user_id}", status_code=status.HTTP_204_NO_CONTENT
)
def remove_member(
    group_id: UUID, member_user_id: UUID, db: DbSession, user: CurrentUser
) -> None:
    groups_service.remove_member(db, user.id, group_id, member_user_id)


@groups_router.get("/{group_id}/feed")
def get_group_feed(
    group_id: UUID,
    db: DbSession,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> GroupFeedResponse:
    return groups_service.get_group_feed(db, user.id, group_id, limit=limit, offset=offset)


@groups_router.get("/{group_id}/ranking")
def get_group_weekly_ranking(
    group_id: UUID,
    db: DbSession,
    user: CurrentUser,
    week_offset: Annotated[int, Query(ge=-520, le=0)] = 0,
) -> GroupWeeklyRankingOut:
    return groups_service.get_group_weekly_ranking(
        db, user.id, group_id, week_offset=week_offset
    )
