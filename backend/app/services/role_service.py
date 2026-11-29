
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.dependencies import AuthContext
from app.models.identity import Permission, Role, RolePermission


class RoleService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_roles(self, context: AuthContext):
        organization_id = context.organization.id

        count_result = await self.db.execute(
            select(func.count(Role.id)).where(
                Role.organization_id == organization_id
            )
        )
        total = count_result.scalar_one()

        result = await self.db.execute(
            select(Role)
            .options(
                selectinload(Role.role_permissions)
                .selectinload(RolePermission.permission)
            )
            .where(Role.organization_id == organization_id)
            .order_by(Role.name)
        )

        roles = result.scalars().all()

        return {
            "items": [
                self._serialize_role(role)
                for role in roles
            ],
            "total": total,
        }

    async def get_role(
        self,
        context: AuthContext,
        role_id: UUID,
    ):
        role = await self._get_role(context, role_id)
        return self._serialize_role(role)

    async def list_permissions(self):
        result = await self.db.execute(
            select(Permission).order_by(Permission.code)
        )

        permissions = result.scalars().all()

        return [
            {
                "code": permission.code,
                "description": permission.description,
            }
            for permission in permissions
        ]

    async def create_role(
        self,
        context: AuthContext,
        name: str,
        description: str | None,
        permission_codes: list[str],
    ):
        organization_id = context.organization.id

        normalized_name = name.strip()

        if normalized_name.lower() == "owner":
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "RESERVED_ROLE_NAME",
                    "message": "Owner is a reserved role name",
                },
            )

        permissions = await self._get_permissions(permission_codes)

        requested_codes = {
            permission.code
            for permission in permissions
        }

        if not requested_codes.issubset(context.permissions):
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ROLE_PERMISSION_ESCALATION",
                    "message": "You cannot grant permissions you do not possess",
                },
            )

        role = Role(
            organization_id=organization_id,
            name=normalized_name,
            description=description,
        )

        self.db.add(role)

        try:
            await self.db.flush()

            for permission in permissions:
                self.db.add(
                    RolePermission(
                        role_id=role.id,
                        permission_id=permission.id,
                    )
                )

            await self.db.commit()

        except IntegrityError as exc:
            await self.db.rollback()

            raise HTTPException(
                status_code=409,
                detail={
                    "code": "ROLE_ALREADY_EXISTS",
                    "message": "A role with this name already exists",
                },
            ) from exc

        return await self.get_role(context, role.id)

    async def update_role_permissions(
        self,
        context: AuthContext,
        role_id: UUID,
        permission_codes: list[str],
    ):
        role = await self._get_role(
            context,
            role_id,
            lock=True,
        )

        self._ensure_custom_role(role)

        permissions = await self._get_permissions(permission_codes)

        requested_codes = {
            permission.code
            for permission in permissions
        }

        if not requested_codes.issubset(context.permissions):
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "ROLE_PERMISSION_ESCALATION",
                    "message": "You cannot grant permissions you do not possess",
                },
            )

        # Replace the complete permission set.
        

        existing_result = await self.db.execute(
            select(RolePermission).where(
                RolePermission.role_id == role.id
            )
        )

        for role_permission in existing_result.scalars().all():
            await self.db.delete(role_permission)

        for permission in permissions:
            self.db.add(
                RolePermission(
                    role_id=role.id,
                    permission_id=permission.id,
                )
            )

        await self.db.commit()

        return await self.get_role(context, role.id)

    async def _get_role(
        self,
        context: AuthContext,
        role_id: UUID,
        lock: bool = False,
    ):
        statement = (
            select(Role)
            .options(
                selectinload(Role.role_permissions)
                .selectinload(RolePermission.permission)
            )
            .where(
                Role.id == role_id,
                Role.organization_id == context.organization.id,
            )
        )

        if lock:
            statement = statement.with_for_update()

        result = await self.db.execute(statement)
        role = result.scalar_one_or_none()

        if role is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "code": "ROLE_NOT_FOUND",
                    "message": "Role not found in this organization",
                },
            )

        return role

    async def _get_permissions(self, permission_codes: list[str]):
        # Remove duplicate codes while preserving order.
        codes = list(dict.fromkeys(permission_codes))

        if not codes:
            return []

        result = await self.db.execute(
            select(Permission).where(
                Permission.code.in_(codes)
            )
        )

        permissions = result.scalars().all()

        found_codes = {permission.code for permission in permissions}
        unknown_codes = set(codes) - found_codes

        if unknown_codes:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "INVALID_PERMISSIONS",
                    "message": "One or more permission codes do not exist",
                    "unknown_permissions": sorted(unknown_codes),
                },
            )

        return permissions

    @staticmethod
    def _ensure_custom_role(role: Role):
        if role.name.lower() == "owner":
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "SYSTEM_ROLE_PROTECTED",
                    "message": "The Owner role cannot be modified",
                },
            )

    @staticmethod
    def _serialize_role(role: Role):
        return {
            "id": role.id,
            "name": role.name,
            "description": role.description,
            "permission_codes": sorted(
                rp.permission.code
                for rp in role.role_permissions
            ),
        }
