
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthContext, require_permission
from app.db.session import get_db
from app.schemas.organization import (
    OrganizationMemberCreate,
    OrganizationMemberListResponse,
    OrganizationMemberResponse,
    OrganizationMemberStatusUpdate,
)
from app.services.organization_member_service import (
    OrganizationMemberService,
)


router = APIRouter(
    prefix="/organizations",
    tags=["organization management"],
)


@router.get(
    "/members",
    response_model=OrganizationMemberListResponse,
)
async def list_members(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    context: AuthContext = Depends(require_permission("member.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await OrganizationMemberService(db).list_members(
        context=context,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/members",
    response_model=OrganizationMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_member(
    payload: OrganizationMemberCreate,
    context: AuthContext = Depends(require_permission("member.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await OrganizationMemberService(db).add_member(
        context=context,
        email=str(payload.email),
        role_id=payload.role_id,
    )


@router.get(
    "/members/{member_id}",
    response_model=OrganizationMemberResponse,
)
async def get_member(
    member_id: UUID,
    context: AuthContext = Depends(require_permission("member.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await OrganizationMemberService(db).get_member(
        context=context,
        member_id=member_id,
    )


@router.patch(
    "/members/{member_id}/status",
    response_model=OrganizationMemberResponse,
)
async def update_member_status(
    member_id: UUID,
    payload: OrganizationMemberStatusUpdate,
    context: AuthContext = Depends(require_permission("member.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await OrganizationMemberService(db).update_member_status(
        context=context,
        member_id=member_id,
        is_active=payload.is_active,
    )
