from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.models import Organization
from app.schemas.products import ProductCreate, ProductUpdate
from app.schemas.warehouses import WarehouseCreate, WarehouseUpdate
from app.services.product_service import ProductService
from app.services.warehouse_service import WarehouseService


@pytest.mark.asyncio
async def test_product_crud_is_scoped_to_organization(db_session, seeded):
    service = ProductService(db_session)
    created = await service.create(
        seeded["organization_id"],
        ProductCreate(sku="NEW-001", name="New Product", unit_price=Decimal("4.25")),
    )
    updated = await service.update(
        seeded["organization_id"], created.id,
        ProductUpdate(name="Renamed Product"),
    )
    assert updated.name == "Renamed Product"

    other = Organization(name="Other tenant", slug=f"other-{uuid4().hex[:8]}")
    db_session.add(other)
    await db_session.commit()
    with pytest.raises(HTTPException) as exc:
        await service.get(other.id, created.id)
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_duplicate_product_sku_returns_conflict(db_session, seeded):
    service = ProductService(db_session)
    first = await service.create(
        seeded["organization_id"],
        ProductCreate(sku="DUPLICATE-SKU-2", name="First", unit_price=Decimal("1.00")),
    )
    with pytest.raises(HTTPException) as duplicate:
        await service.create(
            seeded["organization_id"],
            ProductCreate(sku="DUPLICATE-SKU-2", name="Second", unit_price=Decimal("2.00")),
        )
    assert duplicate.value.status_code == 409


@pytest.mark.asyncio
async def test_warehouse_create_update_and_tenant_isolation(db_session, seeded):
    warehouse = await WarehouseService.create(
        db_session, seeded["organization_id"],
        WarehouseCreate(name="Secondary", code="WH-SECONDARY"),
    )
    updated = await WarehouseService.update(
        db_session, seeded["organization_id"], warehouse.id,
        WarehouseUpdate(is_active=False),
    )
    assert updated.is_active is False

    other = Organization(name="Another tenant", slug=f"tenant-{uuid4().hex[:8]}")
    db_session.add(other)
    await db_session.commit()
    with pytest.raises(HTTPException) as exc:
        await WarehouseService.get(db_session, other.id, warehouse.id)
    assert exc.value.status_code == 404
