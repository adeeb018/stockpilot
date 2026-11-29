import asyncio

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import InventoryBalance, InventoryMovement
from app.services.inventory_service import InventoryService
from app.schemas.inventory import InventoryAdjustmentCreate


@pytest.mark.asyncio
async def test_adjust_stock_increases_balance_and_writes_ledger(db_session, seeded):
    result = await InventoryService.adjust_stock(
        db_session, seeded["organization_id"], seeded["user_id"],
        InventoryAdjustmentCreate(
            product_id=seeded["product_id"], warehouse_id=seeded["warehouse_id"], quantity_delta=7
        ),
    )
    assert result["balance"].quantity_on_hand == 17
    assert result["movement"].quantity_delta == 7
    assert result["movement"].movement_type == "ADJUSTMENT"


@pytest.mark.asyncio
async def test_adjustment_cannot_reduce_stock_below_reserved(db_session, seeded):
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    balance.quantity_reserved = 4
    await db_session.commit()

    with pytest.raises(HTTPException) as exc:
        await InventoryService.adjust_stock(
            db_session, seeded["organization_id"], seeded["user_id"],
            InventoryAdjustmentCreate(
                product_id=seeded["product_id"], warehouse_id=seeded["warehouse_id"], quantity_delta=-7
            ),
        )
    assert exc.value.status_code == 409

    await db_session.refresh(balance)
    assert (balance.quantity_on_hand, balance.quantity_reserved) == (10, 4)
    movements = (await db_session.execute(select(InventoryMovement))).scalars().all()
    assert movements == []


@pytest.mark.asyncio
async def test_concurrent_adjustments_are_atomic(session_factory, seeded):
    async def adjust(delta):
        async with session_factory() as session:
            return await InventoryService.adjust_stock(
                session, seeded["organization_id"], seeded["user_id"],
                InventoryAdjustmentCreate(
                    product_id=seeded["product_id"], warehouse_id=seeded["warehouse_id"], quantity_delta=delta
                ),
            )

    await asyncio.gather(adjust(5), adjust(8))
    async with session_factory() as session:
        balance = (await session.execute(select(InventoryBalance))).scalar_one()
        movements = (await session.execute(select(InventoryMovement))).scalars().all()
        assert balance.quantity_on_hand == 23
        assert len(movements) == 2
