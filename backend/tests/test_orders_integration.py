from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import InventoryBalance, InventoryMovement, Order, StockReservation
from app.models.inventory import MovementType, ReservationStatus
from app.schemas.reservations import ReservationCreate
from app.services.order_fulfillment_service import fulfill_order
from app.services.reservation_service import ReservationService


async def _reserve_full_order(session, seeded):
    return await ReservationService.create(
        session,
        seeded["organization_id"],
        ReservationCreate(
            order_id=seeded["order_id"], product_id=seeded["product_id"],
            warehouse_id=seeded["warehouse_id"], quantity=5,
        ),
    )


@pytest.mark.asyncio
async def test_fulfillment_consumes_stock_and_writes_fulfillment_movement(db_session, seeded):
    reservation = await _reserve_full_order(db_session, seeded)
    result = await fulfill_order(
        db_session, seeded["organization_id"], seeded["order_id"], seeded["user_id"]
    )

    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    movement = (await db_session.execute(select(InventoryMovement))).scalar_one()
    await db_session.refresh(reservation)

    assert result.status == "FULFILLED"
    assert balance.quantity_on_hand == 5
    assert balance.quantity_reserved == 0
    assert movement.movement_type == MovementType.FULFILLMENT
    assert movement.quantity_delta == -5
    assert reservation.status == ReservationStatus.FULFILLED


@pytest.mark.asyncio
async def test_fulfillment_rejects_expired_reservation(db_session, seeded):
    reservation = await _reserve_full_order(db_session, seeded)
    reservation.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    await db_session.commit()

    with pytest.raises(HTTPException) as exc:
        await fulfill_order(
            db_session, seeded["organization_id"], seeded["order_id"], seeded["user_id"]
        )
    assert exc.value.status_code == 409

    order = await db_session.get(Order, seeded["order_id"])
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    await db_session.refresh(reservation)
    assert order.status == "CONFIRMED"
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 5
    assert reservation.status == ReservationStatus.ACTIVE


@pytest.mark.asyncio
async def test_fulfillment_rolls_back_all_changes_when_movement_insert_fails(db_session, seeded):
    reservation = await _reserve_full_order(db_session, seeded)

    # created_by is a foreign key. A non-existent user forces the ledger insert
    # to fail at flush/commit after in-memory balance/order/reservation changes.
    with pytest.raises(Exception):
        await fulfill_order(
            db_session, seeded["organization_id"], seeded["order_id"], uuid4()
        )

    order = await db_session.get(Order, seeded["order_id"])
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    await db_session.refresh(reservation)
    movements = (await db_session.execute(select(InventoryMovement))).scalars().all()

    assert order.status == "CONFIRMED"
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 5
    assert reservation.status == ReservationStatus.ACTIVE
    assert movements == []
