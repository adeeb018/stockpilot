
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

from app.schemas.role import (
    PermissionResponse,
    RoleCreate,
    RoleListResponse,
    RolePermissionsUpdate,
    RoleResponse,
)
from app.services.role_service import RoleService

from app.schemas.invitation import (
    InvitationAccept,
    InvitationAcceptResponse,
    InvitationActionResponse,
    InvitationCreate,
    InvitationResponse,
)

from app.services.invitation_service import InvitationService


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



@router.get(
    "/roles",
    response_model=RoleListResponse,
)
async def list_roles(
    context: AuthContext = Depends(require_permission("role.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await RoleService(db).list_roles(context)


@router.get(
    "/roles/{role_id}",
    response_model=RoleResponse,
)
async def get_role(
    role_id: UUID,
    context: AuthContext = Depends(require_permission("role.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await RoleService(db).get_role(context, role_id)


@router.get(
    "/permissions",
    response_model=list[PermissionResponse],
)
async def list_permissions(
    context: AuthContext = Depends(require_permission("role.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await RoleService(db).list_permissions()


@router.post(
    "/roles",
    response_model=RoleResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_role(
    payload: RoleCreate,
    context: AuthContext = Depends(require_permission("role.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await RoleService(db).create_role(
        context=context,
        name=payload.name,
        description=payload.description,
        permission_codes=payload.permission_codes,
    )


@router.put(
    "/roles/{role_id}/permissions",
    response_model=RoleResponse,
)
async def update_role_permissions(
    role_id: UUID,
    payload: RolePermissionsUpdate,
    context: AuthContext = Depends(require_permission("role.manage")),
    db: AsyncSession = Depends(get_db),
):
    return await RoleService(db).update_role_permissions(
        context=context,
        role_id=role_id,
        permission_codes=payload.permission_codes,
    )


@router.post(
    "/members/invitations",
    response_model=InvitationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_invitation(
    payload: InvitationCreate,
    context: AuthContext = Depends(
        require_permission("member.manage")
    ),
    db: AsyncSession = Depends(get_db),
):
    return await InvitationService(db).create_invitation(
        context=context,
        email=str(payload.email),
        role_id=payload.role_id,
    )


@router.post(
    "/members/invitations/{invitation_id}/resend",
    response_model=InvitationActionResponse,
)
async def resend_invitation(
    invitation_id: UUID,
    context: AuthContext = Depends(
        require_permission("member.manage")
    ),
    db: AsyncSession = Depends(get_db),
):
    return await InvitationService(db).resend_invitation(
        context=context,
        invitation_id=invitation_id,
    )


@router.post(
    "/members/invitations/{invitation_id}/revoke",
    response_model=InvitationActionResponse,
)
async def revoke_invitation(
    invitation_id: UUID,
    context: AuthContext = Depends(
        require_permission("member.manage")
    ),
    db: AsyncSession = Depends(get_db),
):
    return await InvitationService(db).revoke_invitation(
        context=context,
        invitation_id=invitation_id,
    )


@router.post(
    "/invitations/accept",
    response_model=InvitationAcceptResponse,
)
async def accept_invitation(
    payload: InvitationAccept,
    db: AsyncSession = Depends(get_db),
):
    return await InvitationService(db).accept_invitation(
        token=payload.token,
        full_name=payload.full_name,
        password=payload.password,
    )

