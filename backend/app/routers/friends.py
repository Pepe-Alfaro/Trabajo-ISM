from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status

from app.core.deps import CurrentUser, DbSession
from app.models.friends import (
    FriendOut,
    FriendRequestCreateIn,
    FriendRequestResultOut,
    FriendRequestsOut,
    UserSearchOut,
)
from app.utils import friends_service

router = APIRouter(prefix="/friends", tags=["friends"])


@router.get("")
def list_friends(user: CurrentUser, db: DbSession) -> list[FriendOut]:
    return friends_service.list_friends(db, user.id)


@router.get("/requests")
def list_requests(user: CurrentUser, db: DbSession) -> FriendRequestsOut:
    return friends_service.list_requests(db, user.id)


@router.get("/search")
def search(
    user: CurrentUser, db: DbSession, q: Annotated[str, Query(min_length=1, max_length=40)]
) -> list[UserSearchOut]:
    return friends_service.search_users(db, user.id, q)


@router.post("/requests", status_code=status.HTTP_201_CREATED)
def send_request(body: FriendRequestCreateIn, user: CurrentUser, db: DbSession) -> FriendRequestResultOut:
    return friends_service.send_request(db, user.id, body.user_id)


@router.post("/requests/{request_id}/accept")
def accept_request(request_id: UUID, user: CurrentUser, db: DbSession) -> FriendRequestResultOut:
    return friends_service.accept_request(db, user.id, request_id)


@router.delete("/requests/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_request(request_id: UUID, user: CurrentUser, db: DbSession) -> None:
    friends_service.delete_request(db, user.id, request_id)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_friend(user_id: UUID, user: CurrentUser, db: DbSession) -> None:
    friends_service.remove_friend(db, user.id, user_id)
