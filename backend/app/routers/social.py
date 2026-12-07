import math
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import AfterValidator
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.db.models.training_request import RequestStatus
from app.models.social import (
    NearbyUserOut,
    TrainingRequestAcceptOut,
    TrainingRequestActionOut,
    TrainingRequestCreateIn,
    TrainingRequestOut,
    VisibilityActiveOut,
    VisibilityIn,
    VisibilityOut,
)
from app.utils import social_service
from app.utils.auth_deps import CurrentUser

social_router = APIRouter(prefix="/social", tags=["social"])


def _check_finite(value: float) -> float:
    if not math.isfinite(value):
        raise ValueError("Coordenada inválida")
    return value


FiniteLat = Annotated[float, Query(ge=-90.0, le=90.0), AfterValidator(_check_finite)]
FiniteLon = Annotated[float, Query(ge=-180.0, le=180.0), AfterValidator(_check_finite)]


@social_router.get("/visibility", response_model=VisibilityOut)
def get_visibility(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> VisibilityOut:
    return social_service.get_visibility(db, current_user.id)


@social_router.post("/visibility", response_model=VisibilityActiveOut)
def activate_visibility(
    body: VisibilityIn,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> VisibilityActiveOut:
    return social_service.activate_visibility(db, current_user.id, body)


@social_router.put("/visibility", response_model=VisibilityActiveOut)
def update_visibility(
    body: VisibilityIn,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> VisibilityActiveOut:
    return social_service.update_visibility(db, current_user.id, body)


@social_router.delete("/visibility", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_visibility(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    social_service.deactivate_visibility(db, current_user.id)


@social_router.get("/nearby", response_model=list[NearbyUserOut])
def get_nearby_users(
    lat: FiniteLat,
    lon: FiniteLon,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> list[NearbyUserOut]:
    return social_service.get_nearby_users(db, current_user.id, lat, lon)


@social_router.get("/requests", response_model=list[TrainingRequestOut])
def list_training_requests(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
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
    db: Annotated[Session, Depends(get_db)],
) -> TrainingRequestOut:
    return social_service.create_training_request(db, current_user.id, body)


@social_router.post("/requests/{request_id}/accept", response_model=TrainingRequestAcceptOut)
def accept_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> TrainingRequestAcceptOut:
    return social_service.accept_training_request(db, current_user.id, request_id)


@social_router.post("/requests/{request_id}/reject", response_model=TrainingRequestActionOut)
def reject_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> TrainingRequestActionOut:
    return social_service.reject_training_request(db, current_user.id, request_id)


@social_router.post("/requests/{request_id}/cancel", response_model=TrainingRequestActionOut)
def cancel_training_request(
    request_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> TrainingRequestActionOut:
    return social_service.cancel_training_request(db, current_user.id, request_id)
