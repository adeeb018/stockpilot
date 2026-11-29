
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class OrganizationMemberCreate(BaseModel):
    email: EmailStr
    role_id: UUID


class OrganizationMemberStatusUpdate(BaseModel):
    is_active: bool


class OrganizationMemberResponse(BaseModel):
    id: UUID
    user_id: UUID
    email: EmailStr
    full_name: str
    role_id: UUID
    role_name: str
    is_active: bool


class OrganizationMemberListResponse(BaseModel):
    items: list[OrganizationMemberResponse]
    total: int
    limit: int
    offset: int
