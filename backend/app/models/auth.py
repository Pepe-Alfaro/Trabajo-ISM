from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_.]{3,30}$")
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    accept_privacy: Literal[True]

    @field_validator("password")
    @classmethod
    def password_has_letter_and_digit(cls, password: str) -> str:
        if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
            raise ValueError("La contraseña necesita al menos una letra y un número")
        return password


class RefreshRequest(BaseModel):
    refresh_token: str


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    email: str
    display_name: str | None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserPublic
