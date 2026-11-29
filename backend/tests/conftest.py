"""PostgreSQL integration fixtures for StockPilot.

Set STOCKPILOT_TEST_DATABASE_URL (recommended) or DATABASE_URL to a PostgreSQL
URL using the asyncpg driver. Every test gets a private PostgreSQL schema; the
configured database's existing public tables/data are never dropped.
"""
from __future__ import annotations

import os
from uuid import uuid4

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


from app.db.tenant_context import (
    apply_rls_policies,
    set_tenant_context,
)
# Set configuration before importing application modules that cache Settings.
if os.getenv("STOCKPILOT_TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["STOCKPILOT_TEST_DATABASE_URL"]
os.environ.setdefault(
    "JWT_SECRET_KEY",
    "stockpilot-test-only-secret-key-change-this-32-bytes-minimum",
)

from app.models import (  # noqa: E402
    Base,
    InventoryBalance,
    Order,
    OrderItem,
    Organization,
    Product,
    User,
    Warehouse,
)


def _database_url() -> str:
    from app.core.config import get_settings

    url = get_settings().database_url
    if not url.startswith("postgresql+asyncpg://"):
        pytest.fail(
            "Integration tests require PostgreSQL with asyncpg. Set "
            "STOCKPILOT_TEST_DATABASE_URL=postgresql+asyncpg://..."
        )
    return url


@pytest_asyncio.fixture
async def db_engine():
    url = _database_url()
    schema = f"sp_test_{uuid4().hex}"
    admin_engine = create_async_engine(url, pool_pre_ping=True)
    async with admin_engine.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))

    engine = create_async_engine(
        url,
        pool_pre_ping=True,
        connect_args={"server_settings": {"search_path": schema}},
    )
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await apply_rls_policies(conn)

        yield engine
    finally:
        await engine.dispose()
        async with admin_engine.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        await admin_engine.dispose()


@pytest_asyncio.fixture
async def session_factory(db_engine):
    return async_sessionmaker(db_engine, class_=AsyncSession, expire_on_commit=False)


@pytest_asyncio.fixture
async def db_session(session_factory):
    async with session_factory() as session:
        yield session



@pytest_asyncio.fixture
async def seeded(db_session):
    """Create a tenant, user, active product/warehouse, confirmed order and stock."""
    from decimal import Decimal

    org = Organization(
        id=uuid4(),
        name="Test Organization",
        slug=f"test-{uuid4().hex[:10]}",
    )

    user = User(
        email=f"{uuid4().hex}@example.test",
        password_hash="not-used-by-service-tests",
        full_name="Test User",
    )

    # Establish tenant context before inserting tenant-owned records.
    await set_tenant_context(db_session, org.id)

    db_session.add_all([org, user])
    await db_session.flush()

    product = Product(
        organization_id=org.id,
        sku=f"SKU-{uuid4().hex[:8]}",
        name="Test Product",
        unit_price=Decimal("12.50"),
        is_active=True,
    )

    warehouse = Warehouse(
        organization_id=org.id,
        name="Main Warehouse",
        code=f"WH-{uuid4().hex[:8]}",
        is_active=True,
    )

    db_session.add_all([product, warehouse])
    await db_session.flush()

    order = Order(
        organization_id=org.id,
        order_number=f"ORD-{uuid4().hex[:8]}",
        status="CONFIRMED",
        total_amount=Decimal("62.50"),
        created_by=user.id,
    )

    db_session.add(order)
    await db_session.flush()

    item = OrderItem(
        organization_id=org.id,
        order_id=order.id,
        product_id=product.id,
        quantity=5,
        unit_price=Decimal("12.50"),
        line_total=Decimal("62.50"),
    )

    balance = InventoryBalance(
        organization_id=org.id,
        warehouse_id=warehouse.id,
        product_id=product.id,
        quantity_on_hand=10,
        quantity_reserved=0,
    )

    db_session.add_all([item, balance])
    await db_session.commit()

    return {
        "organization_id": org.id,
        "user_id": user.id,
        "product_id": product.id,
        "warehouse_id": warehouse.id,
        "order_id": order.id,
        "order_item_id": item.id,
        "balance_id": balance.id,
    }
