
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthContext
from app.models.auth import AuthSession
from app.models.identity import (
    Organization,
    OrganizationMember,
    Permission,
    Role,
    RolePermission,
    User,
)


class OrganizationMemberService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_members(
        self,
        context: AuthContext,
        limit: int = 20,
        offset: int = 0,
    ):
        organization_id = context.organization.id

        total_result = await self.db.execute(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.organization_id == organization_id
            )
        )
        total = total_result.scalar_one()

        result = await self.db.execute(
            select(OrganizationMember, User, Role)
            .join(User, User.id == OrganizationMember.user_id)
            .join(Role, Role.id == OrganizationMember.role_id)
            .where(
                OrganizationMember.organization_id == organization_id
            )
            .order_by(User.full_name)
            .limit(limit)
            .offset(offset)
        )

        rows = result.all()

        return {
            "items": [
                self._serialize_member(member, user, role)
                for member, user, role in rows
            ],
            "total": total,
            "limit": limit,
            "offset": offset,
        }

    async def get_member(
        self,
        context: AuthContext,
        member_id: UUID,
    ):
        result = await self.db.execute(
            select(OrganizationMember, User, Role)
            .join(User, User.id == OrganizationMember.user_id)
            .join(Role, Role.id == OrganizationMember.role_id)
            .where(
                OrganizationMember.id == member_id,
                OrganizationMember.organization_id
                == context.organization.id,
            )
        )

        row = result.one_or_none()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "MEMBER_NOT_FOUND",
                    "message": "Organization member not found",
                },
            )

        member, user, role = row
        return self._serialize_member(member, user, role)

    async def add_member(
        self,
        context: AuthContext,
        email: str,
        role_id: UUID,
    ):
        organization_id = context.organization.id
        normalized_email = email.strip().lower()

        # Look up the existing global StockPilot user.
        user_result = await self.db.execute(
            select(User).where(
                func.lower(User.email) == normalized_email,
                User.is_active.is_(True),
            )
        )
        user = user_result.scalar_one_or_none()

        if user is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "USER_NOT_FOUND",
                    "message": "No active StockPilot user exists with this email",
                },
            )

        # Ensure the requested role belongs to this organization.
        role_result = await self.db.execute(
            select(Role).where(
                Role.id == role_id,
                Role.organization_id == organization_id,
            )
        )
        role = role_result.scalar_one_or_none()

        if role is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "ROLE_NOT_FOUND",
                    "message": "Role not found in this organization",
                },
            )

        # Only an Owner can assign the Owner role.
        # Ensure assigning this role does not grant permissions outside the caller's permissions.
        role_perms_result = await self.db.execute(
            select(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .where(RolePermission.role_id == role.id)
        )
        requested_codes = set(role_perms_result.scalars().all())

        if not requested_codes.issubset(context.permissions):
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ROLE_PERMISSION_ESCALATION",
                    "message": "You cannot grant permissions you do not possess",
                },
            )
        if role.name == "Owner" and context.role.name != "Owner":
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "OWNER_ROLE_ASSIGNMENT_FORBIDDEN",
                    "message": "Only an Owner can assign the Owner role",
                },
            )

        existing_result = await self.db.execute(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.user_id == user.id,
            )
        )

        if existing_result.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "MEMBERSHIP_ALREADY_EXISTS",
                    "message": "This user already belongs to the organization",
                },
            )

        member = OrganizationMember(
            organization_id=organization_id,
            user_id=user.id,
            role_id=role.id,
            is_active=True,
        )

        self.db.add(member)

        try:
            await self.db.commit()
            await self.db.refresh(member)
        except IntegrityError:
            await self.db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "MEMBERSHIP_CONFLICT",
                    "message": "Unable to create membership because it already exists",
                },
            )

        return self._serialize_member(member, user, role)

    async def update_member_status(
        self,
        context: AuthContext,
        member_id: UUID,
        is_active: bool,
    ):
        organization_id = context.organization.id

        # Serialize membership status changes within this organization.
        # This protects the last active Owner check against concurrent updates.
        organization_result = await self.db.execute(
            select(Organization)
            .where(Organization.id == organization_id)
            .with_for_update()
        )
        organization = organization_result.scalar_one_or_none()

        if organization is None:
            raise HTTPException(status_code=404, detail="Organization not found")

        member_result = await self.db.execute(
            select(OrganizationMember)
            .where(
                OrganizationMember.id == member_id,
                OrganizationMember.organization_id == organization_id,
            )
            .with_for_update()
        )
        member = member_result.scalar_one_or_none()

        if member is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "MEMBER_NOT_FOUND",
                    "message": "Organization member not found",
                },
            )

        user_result = await self.db.execute(
            select(User).where(User.id == member.user_id)
        )
        user = user_result.scalar_one()

        role_result = await self.db.execute(
            select(Role).where(
                Role.id == member.role_id,
                Role.organization_id == organization_id,
            )
        )
        role = role_result.scalar_one()

        if member.is_active == is_active:
            return self._serialize_member(member, user, role)

        if not is_active:
            # Avoid accidentally removing the current user's own access.
            if member.id == context.membership.id:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "CANNOT_DEACTIVATE_SELF",
                        "message": "You cannot deactivate your own membership",
                    },
                )

            # An organization must always have at least one active Owner.
            if role.name == "Owner":
                owner_count_result = await self.db.execute(
                    select(func.count(OrganizationMember.id))
                    .join(Role, Role.id == OrganizationMember.role_id)
                    .where(
                        OrganizationMember.organization_id == organization_id,
                        OrganizationMember.is_active.is_(True),
                        Role.name == "Owner",
                    )
                )

                active_owner_count = owner_count_result.scalar_one()

                if active_owner_count <= 1:
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "code": "LAST_ACTIVE_OWNER",
                            "message": "The last active Owner cannot be deactivated",
                        },
                    )

            member.is_active = False

            # Revoke all active sessions for this user in this organization.
            now = datetime.now(timezone.utc)

            await self.db.execute(
                update(AuthSession)
                .where(
                    AuthSession.user_id == member.user_id,
                    AuthSession.organization_id == organization_id,
                    AuthSession.revoked_at.is_(None),
                )
                .values(revoked_at=now)
            )

        else:
            if not user.is_active:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "USER_INACTIVE",
                        "message": "An inactive StockPilot user cannot be reactivated through membership management",
                    },
                )

            member.is_active = True

        await self.db.commit()
        await self.db.refresh(member)

        return self._serialize_member(member, user, role)

    @staticmethod
    def _serialize_member(member, user, role):
        return {
            "id": member.id,
            "user_id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role_id": role.id,
            "role_name": role.name,
            "is_active": member.is_active,
        }
