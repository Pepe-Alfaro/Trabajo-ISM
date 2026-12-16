from datetime import datetime
from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, computed_field, model_validator

from app.models.auth import Email, Password, Username, avatar_url_for


def empty_to_none(value: object) -> object:
    if isinstance(value, str) and not value.strip():
        return None
    return value


class UserProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    email: str
    display_name: str | None
    height_cm: int | None
    weight_kg: float | None
    accepts_requests: bool
    shares_workouts: bool
    created_at: datetime
    avatar_updated_at: datetime | None = Field(default=None, exclude=True)

    @computed_field
    @property
    def avatar_url(self) -> str | None:
        return avatar_url_for(self.id, self.avatar_updated_at)


class UserUpdate(BaseModel):
    username: Username | None = None
    email: Email | None = None
    display_name: Annotated[
        Annotated[str, Field(max_length=60)] | None, BeforeValidator(empty_to_none)
    ] = None
    height_cm: int | None = Field(default=None, ge=50, le=260)
    weight_kg: Decimal | None = Field(default=None, gt=0, max_digits=5, decimal_places=2)
    accepts_requests: bool | None = None
    shares_workouts: bool | None = None

    @model_validator(mode="after")
    def required_fields_not_null(self) -> Self:
        for field in ("username", "email", "accepts_requests", "shares_workouts"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} no puede ser nulo")
        return self


class PasswordChange(BaseModel):
    current_password: str
    new_password: Password


class AccountDelete(BaseModel):
    password: str
