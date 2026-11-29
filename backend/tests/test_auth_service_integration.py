from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import AuthSession, Permission, Role, RolePermission
from app.schemas.auth import RegisterRequest
from app.services.auth_service import AuthService


def registration_payload():
    return RegisterRequest(
        organization_name="Auth Test Org",
        organization_slug=f"auth-{uuid4().hex[:10]}",
        full_name="Auth Test User",
        email=f"{uuid4().hex}@example.com",
        password="StockPilot-Test-Password-2026!",
    )


@pytest.mark.asyncio
async def test_registration_seeds_order_confirm_permission_for_owner(db_session):
    user, organization_id = await AuthService(db_session).register(registration_payload())
    result = await db_session.execute(
        select(Permission.code)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(Role, Role.id == RolePermission.role_id)
        .where(Role.organization_id == organization_id, Role.name == "Owner")
    )
    codes = set(result.scalars().all())
    assert "order.create" in codes
    assert "order.confirm" in codes
    assert "order.cancel" in codes
    assert "order.fulfill" in codes


@pytest.mark.asyncio
async def test_login_refresh_rotation_and_replay_revokes_session(db_session):
    payload = registration_payload()
    _, organization_id = await AuthService(db_session).register(payload)
    service = AuthService(db_session)

    tokens = await service.login(payload.email, payload.password, organization_id)
    rotated = await service.refresh(tokens.refresh_token)
    assert rotated.refresh_token != tokens.refresh_token

    with pytest.raises(HTTPException) as exc:
        await service.refresh(tokens.refresh_token)
    assert exc.value.status_code == 401

    session = (await db_session.execute(select(AuthSession))).scalar_one()
    assert session.revoked_at is not None


@pytest.mark.asyncio
async def test_login_rejects_non_member_organization(db_session):
    from app.models import Organization, User
    from app.core.security import hash_password

    user = User(
        email=f"{uuid4().hex}@example.test",
        password_hash=hash_password("StockPilot-Test-Password-2026!"),
        full_name="Member Test",
    )
    organization = Organization(name="No membership", slug=f"no-member-{uuid4().hex[:8]}")
    db_session.add_all([user, organization])
    await db_session.commit()

    with pytest.raises(HTTPException) as exc:
        await AuthService(db_session).login(
            user.email, "StockPilot-Test-Password-2026!", organization.id
        )
    assert exc.value.status_code == 403
