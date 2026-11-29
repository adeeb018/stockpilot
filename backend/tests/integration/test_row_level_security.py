
from decimal import Decimal
from uuid import uuid4

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.db.tenant_context import set_tenant_context
from app.models import Organization, Product


async def require_rls_capable_role(session):
    """
    PostgreSQL superusers and BYPASSRLS roles bypass row-level security.
    Skip these tests rather than reporting false-positive results.
    """
    result = await session.execute(
        text("""
            SELECT rolsuper OR rolbypassrls
            FROM pg_roles
            WHERE rolname = current_user
        """)
    )

    bypasses_rls = result.scalar_one()

    if bypasses_rls:
        pytest.skip(
            "RLS tests require a PostgreSQL role without SUPERUSER "
            "or BYPASSRLS privileges."
        )


@pytest.mark.asyncio
async def test_tenant_can_read_own_records(db_session, seeded):
    await require_rls_capable_role(db_session)

    await set_tenant_context(
        db_session,
        seeded["organization_id"],
    )

    result = await db_session.execute(
        select(Product).where(
            Product.id == seeded["product_id"]
        )
    )

    product = result.scalar_one_or_none()
    assert product is not None

    
@pytest.mark.asyncio
async def test_tenant_cannot_read_another_tenant(
    db_session,
    session_factory,
    seeded,
):
    await require_rls_capable_role(db_session)

    await set_tenant_context(
        db_session,
        seeded["organization_id"],
    )

    other_org_id = uuid4()

    async with session_factory() as other_session:
        await set_tenant_context(other_session, other_org_id)

        other_org = Organization(
            id=other_org_id,
            name="Another Organization",
            slug=f"other-{uuid4().hex[:10]}",
        )

        other_session.add(other_org)

        # Ensure the organization exists before inserting its product.
        await other_session.flush()

        other_product = Product(
            organization_id=other_org_id,
            sku=f"OTHER-{uuid4().hex[:8]}",
            name="Other Tenant Product",
            unit_price=Decimal("25.00"),
            is_active=True,
        )

        other_session.add(other_product)
        await other_session.commit()

    result = await db_session.execute(
        select(Product).where(
            Product.organization_id == other_org_id
        )
    )

    assert result.scalars().all() == []


@pytest.mark.asyncio
async def test_tenant_cannot_insert_record_for_another_tenant(
    db_session,
    seeded,
):
    await require_rls_capable_role(db_session)

    await set_tenant_context(
        db_session,
        seeded["organization_id"],
    )

    other_org_id = uuid4()

    product = Product(
        organization_id=other_org_id,
        sku=f"INVALID-{uuid4().hex[:8]}",
        name="Cross Tenant Product",
        unit_price=Decimal("10.00"),
        is_active=True,
    )

    db_session.add(product)

    with pytest.raises(DBAPIError):
        await db_session.commit()

    await db_session.rollback()

    # The tenant context should be reapplied after rollback.
    result = await db_session.execute(
        select(Product).where(
            Product.id == seeded["product_id"]
        )
    )

    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_no_tenant_context_means_no_tenant_data(db_session):
    await require_rls_capable_role(db_session)

    result = await db_session.execute(
        select(Product)
    )

    assert result.scalars().all() == []

    result = await db_session.execute(
        select(Organization)
    )

    assert result.scalars().all() == []


@pytest.mark.asyncio
async def test_no_tenant_context_cannot_insert_product(db_session):
    await require_rls_capable_role(db_session)

    product = Product(
        organization_id=uuid4(),
        sku=f"NO-CONTEXT-{uuid4().hex[:8]}",
        name="Product Without Tenant Context",
        unit_price=Decimal("10.00"),
        is_active=True,
    )

    db_session.add(product)

    with pytest.raises(DBAPIError):
        await db_session.commit()

    await db_session.rollback()


@pytest.mark.asyncio
async def test_tenant_context_survives_commit(db_session, seeded):
    await require_rls_capable_role(db_session)

    await set_tenant_context(
        db_session,
        seeded["organization_id"],
    )

    await db_session.commit()

    result = await db_session.execute(
        select(Product).where(
            Product.id == seeded["product_id"]
        )
    )

    product = result.scalar_one_or_none()
    assert product is not None