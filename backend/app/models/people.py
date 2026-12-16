from uuid import UUID

from pydantic import BaseModel

from app.models.exercises import MuscleGroupOut
from app.models.friends import FriendRelation, UserCardOut


class BestLiftOut(BaseModel):
    exercise_id: int
    name: str
    muscle_group: MuscleGroupOut
    weight_kg: float
    reps: int


class PersonProfileOut(BaseModel):
    user: UserCardOut
    relation: FriendRelation
    request_id: UUID | None
    workouts_visible: bool
    workouts_this_week: int
    workouts_total: int
    best_lifts: list[BestLiftOut]
