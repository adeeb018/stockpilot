
import pytest

from sqlalchemy import select

from app.models import (
    InventoryBalance,
    InventoryMovement,
    Warehouse,
)
from app.services.inventory_analytics_service import (
    InventoryAnalyticsService,
)


async def create_analytics_warehouse(
    db_session,
    organization_id,
    code="WH-ANALYTICS",
):
    warehouse = Warehouse(
        organization_id=organization_id,
        code=code,
        name="Analytics Warehouse",
        is_active=True,
    )

    db_session.add(warehouse)
    await db_session.flush()

    return warehouse


@pytest.mark.asyncio
async def test_low_stock_report_uses_available_quantity(
    db_session,
    seeded,
):
    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    balance.quantity_reserved = 8
    await db_session.commit()

    result = await InventoryAnalyticsService.get_low_stock(
        db=db_session,
        organization_id=seeded["organization_id"],
        threshold=2,
    )

    assert len(result) == 1
    assert result[0]["product_id"] == seeded["product_id"]
    assert result[0]["quantity_on_hand"] == 10
    assert result[0]["quantity_reserved"] == 8
    assert result[0]["available_quantity"] == 2
    assert result[0]["threshold"] == 2


@pytest.mark.asyncio
async def test_inventory_valuation_calculation(
    db_session,
    seeded,
):
    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    balance.quantity_reserved = 2
    await db_session.commit()

    result = await InventoryAnalyticsService.get_inventory_valuation(
        db=db_session,
        organization_id=seeded["organization_id"],
    )

    assert result["total_products"] == 1
    assert result["total_warehouses"] == 1
    assert result["total_quantity_on_hand"] == 10
    assert result["total_quantity_reserved"] == 2
    assert result["total_available_quantity"] == 8

    # Seeded product price is 12.50.
    assert result["total_on_hand_value"] == 125
    assert result["total_available_value"] == 100


@pytest.mark.asyncio
async def test_warehouse_inventory_summary(
    db_session,
    seeded,
):
    await create_analytics_warehouse(
        db_session,
        seeded["organization_id"],
    )

    result = await InventoryAnalyticsService.get_warehouse_summaries(
        db=db_session,
        organization_id=seeded["organization_id"],
    )

    assert len(result) == 2

    source = next(
        row for row in result
        if row["warehouse_id"] == seeded["warehouse_id"]
    )

    assert source["product_count"] == 1
    assert source["total_quantity_on_hand"] == 10
    assert source["total_quantity_reserved"] == 0
    assert source["total_available_quantity"] == 10


@pytest.mark.asyncio
async def test_movement_summary_groups_by_type(
    db_session,
    seeded,
):
    db_session.add_all(
        [
            InventoryMovement(
                organization_id=seeded["organization_id"],
                product_id=seeded["product_id"],
                warehouse_id=seeded["warehouse_id"],
                movement_type="ADJUSTMENT",
                quantity_delta=10,
                reference_type="TEST",
                created_by=seeded["user_id"],
            ),
            InventoryMovement(
                organization_id=seeded["organization_id"],
                product_id=seeded["product_id"],
                warehouse_id=seeded["warehouse_id"],
                movement_type="FULFILLMENT",
                quantity_delta=-3,
                reference_type="TEST",
                created_by=seeded["user_id"],
            ),
        ]
    )

    await db_session.commit()

    result = await InventoryAnalyticsService.get_movement_summary(
        db=db_session,
        organization_id=seeded["organization_id"],
    )

    assert result["total_movements"] == 2

    summaries = {
        row["movement_type"]: row
        for row in result["movement_types"]
    }

    assert summaries["ADJUSTMENT"]["movement_count"] == 1
    assert summaries["ADJUSTMENT"]["quantity_in"] == 10
    assert summaries["ADJUSTMENT"]["quantity_out"] == 0
    assert summaries["ADJUSTMENT"]["net_quantity_delta"] == 10

    assert summaries["FULFILLMENT"]["movement_count"] == 1
    assert summaries["FULFILLMENT"]["quantity_in"] == 0
    assert summaries["FULFILLMENT"]["quantity_out"] == 3
    assert summaries["FULFILLMENT"]["net_quantity_delta"] == -3


@pytest.mark.asyncio
async def test_product_stock_report_across_warehouses(
    db_session,
    seeded,
):
    destination = await create_analytics_warehouse(
        db_session,
        seeded["organization_id"],
    )

    destination_balance = InventoryBalance(
        organization_id=seeded["organization_id"],
        product_id=seeded["product_id"],
        warehouse_id=destination.id,
        quantity_on_hand=15,
        quantity_reserved=5,
    )

    db_session.add(destination_balance)
    await db_session.commit()

    result = await InventoryAnalyticsService.get_product_stock(
        db=db_session,
        organization_id=seeded["organization_id"],
        product_id=seeded["product_id"],
    )

    assert result["product_id"] == seeded["product_id"]
    assert result["total_quantity_on_hand"] == 25
    assert result["total_quantity_reserved"] == 5
    assert result["total_available_quantity"] == 20
    assert len(result["warehouses"]) == 2

    destination_row = next(
        row for row in result["warehouses"]
        if row["warehouse_id"] == destination.id
    )

    assert destination_row["quantity_on_hand"] == 15
    assert destination_row["quantity_reserved"] == 5
    assert destination_row["available_quantity"] == 10


@pytest.mark.asyncio
async def test_product_stock_report_returns_404_for_unknown_product(
    db_session,
    seeded,
):
    from uuid import uuid4

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        await InventoryAnalyticsService.get_product_stock(
            db=db_session,
            organization_id=seeded["organization_id"],
            product_id=uuid4(),
        )

    assert exc.value.status_code == 404
