
from uuid import UUID

from pydantic import BaseModel, Field


class RoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    description: str | None = Field(default=None, max_length=500)
    permission_codes: list[str] = Field(default_factory=list)


class RolePermissionsUpdate(BaseModel):
    permission_codes: list[str]


class RoleResponse(BaseModel):
    id: UUID
    name: str
    description: str | None
    permission_codes: list[str]


class RoleListResponse(BaseModel):
    items: list[RoleResponse]
    total: int


class PermissionResponse(BaseModel):
    code: str
    description: str | None
