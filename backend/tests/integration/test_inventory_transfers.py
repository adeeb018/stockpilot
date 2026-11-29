
import pytest

from fastapi import HTTPException
from sqlalchemy import select

from app.models import (
    InventoryBalance,
    InventoryMovement,
    Warehouse,
)
from app.schemas.inventory import InventoryTransferCreate
from app.services.inventory_transfer_service import InventoryTransferService


async def create_destination_warehouse(db_session, organization_id):
    warehouse = Warehouse(
        organization_id=organization_id,
        code="WH-TRANSFER",
        name="Transfer Warehouse",
        is_active=True,
    )

    db_session.add(warehouse)
    await db_session.flush()

    return warehouse


@pytest.mark.asyncio
async def test_successful_inventory_transfer(
    db_session,
    seeded,
):
    destination = await create_destination_warehouse(
        db_session,
        seeded["organization_id"],
    )

    data = InventoryTransferCreate(
        product_id=seeded["product_id"],
        source_warehouse_id=seeded["warehouse_id"],
        destination_warehouse_id=destination.id,
        quantity=4,
    )

    result = await InventoryTransferService.transfer_stock(
        db=db_session,
        organization_id=seeded["organization_id"],
        user_id=seeded["user_id"],
        data=data,
    )

    source_balance = await db_session.scalar(
        select(InventoryBalance).where(
            InventoryBalance.organization_id == seeded["organization_id"],
            InventoryBalance.product_id == seeded["product_id"],
            InventoryBalance.warehouse_id == seeded["warehouse_id"],
        )
    )

    destination_balance = await db_session.scalar(
        select(InventoryBalance).where(
            InventoryBalance.organization_id == seeded["organization_id"],
            InventoryBalance.product_id == seeded["product_id"],
            InventoryBalance.warehouse_id == destination.id,
        )
    )

    assert source_balance.quantity_on_hand == 6
    assert source_balance.quantity_reserved == 0

    assert destination_balance.quantity_on_hand == 4
    assert destination_balance.quantity_reserved == 0

    movements = (
        await db_session.execute(
            select(InventoryMovement).where(
                InventoryMovement.reference_id == result["transfer_id"],
                InventoryMovement.reference_type == "INVENTORY_TRANSFER",
            )
        )
    ).scalars().all()

    assert len(movements) == 2

    movement_by_type = {
        movement.movement_type: movement
        for movement in movements
    }

    assert movement_by_type["TRANSFER_OUT"].quantity_delta == -4
    assert movement_by_type["TRANSFER_IN"].quantity_delta == 4

    assert (
        movement_by_type["TRANSFER_OUT"].warehouse_id
        == seeded["warehouse_id"]
    )

    assert (
        movement_by_type["TRANSFER_IN"].warehouse_id
        == destination.id
    )

    assert (
        movement_by_type["TRANSFER_OUT"].created_by
        == seeded["user_id"]
    )

    assert (
        movement_by_type["TRANSFER_IN"].created_by
        == seeded["user_id"]
    )


@pytest.mark.asyncio
async def test_transfer_cannot_use_reserved_stock(
    db_session,
    seeded,
):
    destination = await create_destination_warehouse(
        db_session,
        seeded["organization_id"],
    )

    source_balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    source_balance.quantity_reserved = 8
    await db_session.commit()

    data = InventoryTransferCreate(
        product_id=seeded["product_id"],
        source_warehouse_id=seeded["warehouse_id"],
        destination_warehouse_id=destination.id,
        quantity=3,
    )

    with pytest.raises(HTTPException) as exc:
        await InventoryTransferService.transfer_stock(
            db=db_session,
            organization_id=seeded["organization_id"],
            user_id=seeded["user_id"],
            data=data,
        )

    assert exc.value.status_code == 409
    assert exc.value.detail == "Insufficient available stock for transfer"

    await db_session.refresh(source_balance)

    assert source_balance.quantity_on_hand == 10
    assert source_balance.quantity_reserved == 8

    movements = (
        await db_session.execute(
            select(InventoryMovement).where(
                InventoryMovement.reference_type == "INVENTORY_TRANSFER",
            )
        )
    ).scalars().all()

    assert len(movements) == 0


@pytest.mark.asyncio
async def test_transfer_cannot_exceed_source_stock(
    db_session,
    seeded,
):
    destination = await create_destination_warehouse(
        db_session,
        seeded["organization_id"],
    )

    data = InventoryTransferCreate(
        product_id=seeded["product_id"],
        source_warehouse_id=seeded["warehouse_id"],
        destination_warehouse_id=destination.id,
        quantity=11,
    )

    with pytest.raises(HTTPException) as exc:
        await InventoryTransferService.transfer_stock(
            db=db_session,
            organization_id=seeded["organization_id"],
            user_id=seeded["user_id"],
            data=data,
        )

    assert exc.value.status_code == 409

    source_balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    assert source_balance.quantity_on_hand == 10
    assert source_balance.quantity_reserved == 0

    destination_balance = await db_session.scalar(
        select(InventoryBalance).where(
            InventoryBalance.organization_id == seeded["organization_id"],
            InventoryBalance.product_id == seeded["product_id"],
            InventoryBalance.warehouse_id == destination.id,
        )
    )

    # Destination balance initialization is rolled back too.
    assert destination_balance is None


@pytest.mark.asyncio
async def test_transfer_to_same_warehouse_is_rejected(
    db_session,
    seeded,
):
    data = InventoryTransferCreate(
        product_id=seeded["product_id"],
        source_warehouse_id=seeded["warehouse_id"],
        destination_warehouse_id=seeded["warehouse_id"],
        quantity=2,
    )

    with pytest.raises(HTTPException) as exc:
        await InventoryTransferService.transfer_stock(
            db=db_session,
            organization_id=seeded["organization_id"],
            user_id=seeded["user_id"],
            data=data,
        )

    assert exc.value.status_code == 400
    assert (
        exc.value.detail
        == "Source and destination warehouses must be different"
    )
