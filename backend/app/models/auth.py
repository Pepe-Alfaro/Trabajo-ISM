from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field


def password_has_letter_and_digit(password: str) -> str:
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise ValueError("La contraseña necesita al menos una letra y un número")
    return password


Username = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_.]{3,30}$")]
Email = Annotated[EmailStr, Field(max_length=255)]
Password = Annotated[
    str, Field(min_length=8, max_length=128), AfterValidator(password_has_letter_and_digit)
]


class RegisterRequest(BaseModel):
    username: Username
    email: Email
    password: Password
    accept_privacy: Literal[True]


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
