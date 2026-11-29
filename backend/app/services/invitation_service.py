
import hashlib
import secrets
import hmac

from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthContext
from app.core.security import hash_password
from app.db.tenant_context import set_tenant_context

from app.models.identity import (
    OrganizationMember,
    Permission,
    Role,
    RolePermission,
    User,
)
from app.models.invitation import OrganizationInvitation

from app.services.email_service import EmailService


class InvitationService:

    INVITATION_HOURS = 24

    def __init__(self, db: AsyncSession):
        self.db = db

    @staticmethod
    def _generate_token(
        organization_id: UUID,
        invitation_id: UUID,
    ) -> tuple[str, str]:

        secret = secrets.token_urlsafe(32)

        token = (
            f"{organization_id}."
            f"{invitation_id}."
            f"{secret}"
        )

        token_hash = hashlib.sha256(
            secret.encode()
        ).hexdigest()

        return token, token_hash

    @staticmethod
    def _hash_secret(secret: str) -> str:
        return hashlib.sha256(
            secret.encode()
        ).hexdigest()

    async def _validate_assignable_role(
        self,
        context: AuthContext,
        role_id: UUID,
    ) -> Role:

        result = await self.db.execute(
            select(Role).where(
                Role.id == role_id,
                Role.organization_id == context.organization.id,
            )
        )

        role = result.scalar_one_or_none()

        if role is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "ROLE_NOT_FOUND",
                    "message": "Role not found in this organization",
                },
            )

        if role.name.lower() == "owner":
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "OWNER_INVITATION_FORBIDDEN",
                    "message": "The Owner role cannot be assigned through invitations",
                },
            )

        result = await self.db.execute(
            select(Permission.code)
            .join(
                RolePermission,
                RolePermission.permission_id == Permission.id,
            )
            .where(RolePermission.role_id == role.id)
        )

        role_permissions = set(result.scalars().all())

        # A manager must not grant permissions they do not possess.
        if not role_permissions.issubset(context.permissions):
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ROLE_PERMISSION_ESCALATION",
                    "message": "You cannot assign a role with permissions you do not possess",
                },
            )

        return role

    async def _send_invitation_email(
        self,
        invitation: OrganizationInvitation,
        context: AuthContext,
        role: Role,
        token: str,
    ) -> None:

        from app.core.config import get_settings

        settings = get_settings()

        invitation_url = (
            f"{settings.frontend_base_url.rstrip('/')}"
            f"/accept-invitation?token={token}"
        )

        try:
            await EmailService.send_invitation(
                recipient=invitation.email,
                organization_name=context.organization.name,
                inviter_name=context.user.full_name,
                role_name=role.name,
                invitation_url=invitation_url,
            )

        except Exception as exc:
            # Revoke an invitation if delivery fails.
            invitation.revoked_at = datetime.now(timezone.utc)
            await self.db.commit()

            raise HTTPException(
                status_code=502,
                detail={
                    "code": "INVITATION_EMAIL_FAILED",
                    "message": "Invitation could not be delivered",
                },
            ) from exc

    async def create_invitation(
        self,
        context: AuthContext,
        email: str,
        role_id: UUID,
    ):

        organization_id = context.organization.id
        email = email.strip().lower()

        role = await self._validate_assignable_role(
            context,
            role_id,
        )

        # This endpoint is specifically for new users.
        existing_user_result = await self.db.execute(
            select(User.id).where(
                func.lower(User.email) == email
            )
        )

        if existing_user_result.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "USER_ALREADY_REGISTERED",
                    "message": "This email already has a StockPilot account. Use the existing member endpoint instead.",
                },
            )

        now = datetime.now(timezone.utc)

        # Check existing pending invitation.
        existing_result = await self.db.execute(
            select(OrganizationInvitation)
            .where(
                OrganizationInvitation.organization_id
                == organization_id,
                OrganizationInvitation.email == email,
                OrganizationInvitation.accepted_at.is_(None),
                OrganizationInvitation.revoked_at.is_(None),
            )
            .with_for_update()
        )

        existing = existing_result.scalar_one_or_none()

        if existing is not None:
            if existing.expires_at > now:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "INVITATION_ALREADY_PENDING",
                        "message": "An active invitation already exists. Resend it instead.",
                    },
                )

            existing.revoked_at = now


        from uuid import uuid4

        invitation_id = uuid4()

        token, token_hash = self._generate_token(
            organization_id,
            invitation_id,
        )

        invitation = OrganizationInvitation(
            id=invitation_id,
            organization_id=organization_id,
            email=email,
            role_id=role.id,
            invited_by_user_id=context.user.id,
            token_hash=token_hash,
            expires_at=now + timedelta(hours=self.INVITATION_HOURS),
        )

        self.db.add(invitation)

        try:
            await self.db.commit()
            await self.db.refresh(invitation)

        except IntegrityError as exc:
            await self.db.rollback()

            raise HTTPException(
                status_code=409,
                detail={
                    "code": "INVITATION_CONFLICT",
                    "message": "A pending invitation already exists",
                },
            ) from exc

        await self._send_invitation_email(
            invitation,
            context,
            role,
            token,
        )

        return {
            "id": invitation.id,
            "email": invitation.email,
            "role_name": role.name,
            "expires_at": invitation.expires_at,
        }

    async def resend_invitation(
        self,
        context: AuthContext,
        invitation_id: UUID,
    ):

        result = await self.db.execute(
            select(OrganizationInvitation)
            .where(
                OrganizationInvitation.id == invitation_id,
                OrganizationInvitation.organization_id
                == context.organization.id,
            )
            .with_for_update()
        )

        invitation = result.scalar_one_or_none()

        if invitation is None:
            raise HTTPException(
                status_code=404,
                detail="Invitation not found",
            )

        if (
            invitation.accepted_at is not None
            or invitation.revoked_at is not None
        ):
            raise HTTPException(
                status_code=409,
                detail="This invitation cannot be resent",
            )

        user_result = await self.db.execute(
            select(User.id).where(
                func.lower(User.email) == invitation.email
            )
        )

        if user_result.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=409,
                detail="This email now belongs to an existing user. Add the existing user instead.",
            )

        role_result = await self.db.execute(
            select(Role).where(
                Role.id == invitation.role_id,
                Role.organization_id == context.organization.id,
            )
        )

        role = role_result.scalar_one_or_none()

        if role is None or role.name.lower() == "owner":
            raise HTTPException(
                status_code=409,
                detail="The invitation role is no longer valid",
            )

        now = datetime.now(timezone.utc)

        token, token_hash = self._generate_token(
            context.organization.id,
            invitation.id,
        )

        invitation.token_hash = token_hash
        invitation.expires_at = now + timedelta(
            hours=self.INVITATION_HOURS
        )

        await self.db.commit()

        await self._send_invitation_email(
            invitation,
            context,
            role,
            token,
        )

        return {
            "id": invitation.id,
            "email": invitation.email,
            "message": "Invitation resent successfully",
        }

    async def revoke_invitation(
        self,
        context: AuthContext,
        invitation_id: UUID,
    ):

        result = await self.db.execute(
            select(OrganizationInvitation)
            .where(
                OrganizationInvitation.id == invitation_id,
                OrganizationInvitation.organization_id
                == context.organization.id,
            )
            .with_for_update()
        )

        invitation = result.scalar_one_or_none()

        if invitation is None:
            raise HTTPException(
                status_code=404,
                detail="Invitation not found",
            )

        if invitation.accepted_at is not None:
            raise HTTPException(
                status_code=409,
                detail="An accepted invitation cannot be revoked",
            )

        if invitation.revoked_at is None:
            invitation.revoked_at = datetime.now(timezone.utc)
            await self.db.commit()

        return {
            "id": invitation.id,
            "email": invitation.email,
            "message": "Invitation revoked",
        }

    async def accept_invitation(
        self,
        token: str,
        full_name: str,
        password: str,
    ):

        # Token format:
        # organization_uuid.invitation_uuid.random_secret

        try:
            organization_str, invitation_str, secret = token.split(".", 2)

            organization_id = UUID(organization_str)
            invitation_id = UUID(invitation_str)

            if not secret:
                raise ValueError("Missing secret")

        except (ValueError, TypeError):
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "INVALID_INVITATION_TOKEN",
                    "message": "Invitation token is invalid",
                },
            )

        # Set tenant context before querying the RLS-protected table.
        await set_tenant_context(
            self.db,
            organization_id,
        )

        result = await self.db.execute(
            select(OrganizationInvitation)
            .where(
                OrganizationInvitation.id == invitation_id,
                OrganizationInvitation.organization_id
                == organization_id,
            )
            .with_for_update()
        )

        invitation = result.scalar_one_or_none()

        invalid = HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_OR_EXPIRED_INVITATION",
                "message": "Invitation is invalid, expired, or already used",
            },
        )

        if invitation is None:
            raise invalid

        supplied_hash = self._hash_secret(secret)

        if not hmac.compare_digest(
            invitation.token_hash,
            supplied_hash,
        ):
            raise invalid

        now = datetime.now(timezone.utc)

        if (
            invitation.accepted_at is not None
            or invitation.revoked_at is not None
            or invitation.expires_at <= now
        ):
            raise invalid

        # Recheck global user email uniqueness.
        user_result = await self.db.execute(
            select(User.id).where(
                func.lower(User.email) == invitation.email
            )
        )

        if user_result.scalar_one_or_none() is not None:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "USER_ALREADY_REGISTERED",
                    "message": "An account with this email already exists. Ask the organization administrator to add your existing account.",
                },
            )

        role_result = await self.db.execute(
            select(Role).where(
                Role.id == invitation.role_id,
                Role.organization_id == organization_id,
            )
        )

        role = role_result.scalar_one_or_none()

        if role is None or role.name.lower() == "owner":
            raise HTTPException(
                status_code=409,
                detail="The assigned role is no longer valid",
            )

        user = User(
            email=invitation.email,
            full_name=full_name.strip(),
            password_hash=hash_password(password),
            is_active=True,
        )

        self.db.add(user)

        try:
            await self.db.flush()

            membership = OrganizationMember(
                organization_id=organization_id,
                user_id=user.id,
                role_id=invitation.role_id,
                is_active=True,
            )

            self.db.add(membership)

            invitation.accepted_at = now

            await self.db.commit()

        except IntegrityError as exc:
            await self.db.rollback()

            raise HTTPException(
                status_code=409,
                detail={
                    "code": "INVITATION_ACCEPTANCE_CONFLICT",
                    "message": "The account could not be created. The invitation may have already been used.",
                },
            ) from exc

        return {
            "message": "Invitation accepted successfully. You can now log in.",
            "email": user.email,
            "organization_id": organization_id,
        }
