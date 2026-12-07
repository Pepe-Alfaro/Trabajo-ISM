from uuid import UUID

from fastapi import APIRouter

from app.core.deps import CurrentUser, DbSession
from app.models.routines import RoutineDetail, RoutineListItem, RoutineUpsert
from app.utils.routines import (
    create_routine,
    delete_routine,
    get_routine,
    list_routines,
    update_routine,
)

router = APIRouter(prefix="/routines", tags=["routines"])


@router.get("")
def get_routines(db: DbSession, user: CurrentUser) -> list[RoutineListItem]:
    return list_routines(db, user.id)


@router.post("", status_code=201)
def post_routine(body: RoutineUpsert, db: DbSession, user: CurrentUser) -> RoutineDetail:
    return create_routine(db, user.id, body)


@router.get("/{routine_id}")
def get_routine_detail(routine_id: UUID, db: DbSession, user: CurrentUser) -> RoutineDetail:
    return get_routine(db, user.id, routine_id)


@router.put("/{routine_id}")
def put_routine(
    routine_id: UUID, body: RoutineUpsert, db: DbSession, user: CurrentUser
) -> RoutineDetail:
    return update_routine(db, user.id, routine_id, body)


@router.delete("/{routine_id}", status_code=204)
def remove_routine(routine_id: UUID, db: DbSession, user: CurrentUser) -> None:
    delete_routine(db, user.id, routine_id)
