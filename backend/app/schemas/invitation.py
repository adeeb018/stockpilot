
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class InvitationCreate(BaseModel):
    email: EmailStr
    role_id: UUID


class InvitationAccept(BaseModel):
    token: str = Field(min_length=20, max_length=2048)

    full_name: str = Field(
        min_length=2,
        max_length=150,
    )

    password: str = Field(
        min_length=12,
        max_length=128,
    )


class InvitationResponse(BaseModel):
    id: UUID
    email: EmailStr
    role_name: str
    expires_at: datetime


class InvitationAcceptResponse(BaseModel):
    message: str
    email: EmailStr
    organization_id: UUID


class InvitationActionResponse(BaseModel):
    id: UUID
    email: EmailStr
    message: str
