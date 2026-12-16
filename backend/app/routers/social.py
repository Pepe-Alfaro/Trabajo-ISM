import math
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, status
from pydantic import AfterValidator

from app.core.deps import CurrentUser, DbSession
from app.db.models.training_request import RequestStatus
from app.models.social import (
    PartnerCandidateOut,
    WorkoutInviteAcceptIn,
    WorkoutInviteAcceptOut,
    WorkoutInviteCreateIn,
    WorkoutInviteOut,
    LiveProgressIn,
    SharedSessionStatusOut,
    NearbyUserOut,
    TrainingRequestAcceptOut,
    TrainingRequestActionOut,
    TrainingRequestCreateIn,
    TrainingRequestOut,
    VisibilityActiveOut,
    VisibilityIn,
    VisibilityOut,
)
from app.routers.groups import groups_router
from app.utils import invite_service, shared_session_service, social_service

social_router = APIRouter(prefix="/social", tags=["social"])
social_router.include_router(groups_router)


def _check_finite(value: float) -> float:
    if not math.isfinite(value):
        raise ValueError("Coordenada inválida")
    return value


FiniteLat = Annotated[float, Query(ge=-90.0, le=90.0), AfterValidator(_check_finite)]
FiniteLon = Annotated[float, Query(ge=-180.0, le=180.0), AfterValidator(_check_finite)]


@social_router.get("/visibility", response_model=VisibilityOut)
def get_visibility(
    current_user: CurrentUser,
    db: DbSession,
) -> VisibilityOut:
    return social_service.get_visibility(db, current_user.id)


@social_router.post("/visibility", response_model=VisibilityActiveOut)
def activate_visibility(
    body: VisibilityIn,
    current_user: CurrentUser,
    db: DbSession,
) -> VisibilityActiveOut:
    return social_service.activate_visibility(db, current_user.id, body)


@social_router.put("/visibility", response_model=VisibilityActiveOut)
def update_visibility(
    body: VisibilityIn,
    current_user: CurrentUser,
    db: DbSession,
) -> VisibilityActiveOut:
    return social_service.update_visibility(db, current_user.id, body)


@social_router.delete("/visibility", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_visibility(
    current_user: CurrentUser,
    db: DbSession,
) -> None:
    social_service.deactivate_visibility(db, current_user.id)


@social_router.get("/nearby", response_model=list[NearbyUserOut])
def get_nearby_users(
    lat: FiniteLat,
    lon: FiniteLon,
    current_user: CurrentUser,
    db: DbSession,
) -> list[NearbyUserOut]:
    return social_service.get_nearby_users(db, current_user.id, lat, lon)


@social_router.get("/requests", response_model=list[TrainingRequestOut])
def list_training_requests(
    current_user: CurrentUser,
    db: DbSession,
    box: Annotated[Literal["received", "sent"], Query()] = "received",
    request_status: Annotated[RequestStatus | None, Query(alias="status")] = None,
) -> list[TrainingRequestOut]:
    return social_service.list_training_requests(db, current_user.id, box, request_status)


@social_router.post(
    "/requests",
    response_model=TrainingRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_training_request(
    body: TrainingRequestCreateIn,
    current_user: CurrentUser,
    db: DbSession,
) -> TrainingRequestOut:
    return social_service.create_training_request(db, current_user.id, body)


@social_router.post("/requests/{request_id}/accept", response_model=TrainingRequestAcceptOut)
def accept_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> TrainingRequestAcceptOut:
    return social_service.accept_training_request(db, current_user.id, request_id)


@social_router.post("/requests/{request_id}/reject", response_model=TrainingRequestActionOut)
def reject_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> TrainingRequestActionOut:
    return social_service.reject_training_request(db, current_user.id, request_id)


@social_router.post("/requests/{request_id}/cancel", response_model=TrainingRequestActionOut)
def cancel_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> TrainingRequestActionOut:
    return social_service.cancel_training_request(db, current_user.id, request_id)


@social_router.get("/session", response_model=SharedSessionStatusOut)
def get_shared_session(
    current_user: CurrentUser,
    db: DbSession,
) -> SharedSessionStatusOut:
    return shared_session_service.get_session_status(db, current_user.id)


@social_router.put("/session/progress", status_code=status.HTTP_204_NO_CONTENT)
def update_live_progress(
    body: LiveProgressIn,
    current_user: CurrentUser,
    db: DbSession,
) -> None:
    shared_session_service.update_live_progress(db, current_user.id, body)


@social_router.post("/session/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_shared_session(
    current_user: CurrentUser,
    db: DbSession,
) -> None:
    shared_session_service.leave_session(db, current_user.id)


@social_router.get("/partners", response_model=list[PartnerCandidateOut])
def list_partner_candidates(
    current_user: CurrentUser,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=30)] = None,
) -> list[PartnerCandidateOut]:
    return invite_service.list_partner_candidates(db, current_user.id, q)


@social_router.get("/invites", response_model=list[WorkoutInviteOut])
def list_invites(
    current_user: CurrentUser,
    db: DbSession,
    box: Annotated[Literal["received", "sent"], Query()] = "received",
) -> list[WorkoutInviteOut]:
    return invite_service.list_invites(db, current_user.id, box)


@social_router.post("/invites", response_model=WorkoutInviteOut, status_code=status.HTTP_201_CREATED)
def create_invite(
    body: WorkoutInviteCreateIn,
    current_user: CurrentUser,
    db: DbSession,
) -> WorkoutInviteOut:
    return invite_service.create_invite(db, current_user.id, body)


@social_router.post("/invites/{invite_id}/accept", response_model=WorkoutInviteAcceptOut)
def accept_invite(
    invite_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
    body: WorkoutInviteAcceptIn | None = None,
) -> WorkoutInviteAcceptOut:
    return invite_service.accept_invite(db, current_user.id, invite_id, body or WorkoutInviteAcceptIn())


@social_router.post("/invites/{invite_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
def reject_invite(
    invite_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> None:
    invite_service.reject_invite(db, current_user.id, invite_id)


@social_router.post("/invites/{invite_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
def cancel_invite(
    invite_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> None:
    invite_service.cancel_invite(db, current_user.id, invite_id)

