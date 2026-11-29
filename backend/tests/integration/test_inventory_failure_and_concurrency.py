
import asyncio
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.db.tenant_context import set_tenant_context

from app.models import (
    InventoryBalance,
    InventoryMovement,
    Order,
    OrderItem,
    StockReservation,
)
from app.models.inventory import MovementType, ReservationStatus
from app.schemas.reservations import ReservationCreate
from app.services.order_fulfillment_service import fulfill_order
from app.services.reservation_service import ReservationService


async def test_reservation_cannot_exceed_order_quantity(db_session, seeded):
    with pytest.raises(HTTPException) as exc_info:
        await ReservationService.create(
            db=db_session,
            organization_id=seeded["organization_id"],
            data=ReservationCreate(
                order_id=seeded["order_id"],
                product_id=seeded["product_id"],
                warehouse_id=seeded["warehouse_id"],
                quantity=6,
            ),
        )

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == (
        "Reservation exceeds the remaining order quantity"
    )

    reservations = await db_session.scalar(
        select(func.count(StockReservation.id)).where(
            StockReservation.order_id == seeded["order_id"]
        )
    )

    assert reservations == 0

    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 0


async def test_reservation_cannot_exceed_available_stock(db_session, seeded):
    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    # Only one unit remains available.
    balance.quantity_reserved = 9
    await db_session.commit()

    with pytest.raises(HTTPException) as exc_info:
        await ReservationService.create(
            db=db_session,
            organization_id=seeded["organization_id"],
            data=ReservationCreate(
                order_id=seeded["order_id"],
                product_id=seeded["product_id"],
                warehouse_id=seeded["warehouse_id"],
                quantity=2,
            ),
        )

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Insufficient available stock"

    await db_session.refresh(balance)

    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 9

    reservations = await db_session.scalar(
        select(func.count(StockReservation.id)).where(
            StockReservation.order_id == seeded["order_id"]
        )
    )

    assert reservations == 0


async def test_fulfillment_fails_with_incomplete_reservations(
    db_session,
    seeded,
):
    # The order requires five units, but only four are reserved.
    reservation = await ReservationService.create(
        db=db_session,
        organization_id=seeded["organization_id"],
        data=ReservationCreate(
            order_id=seeded["order_id"],
            product_id=seeded["product_id"],
            warehouse_id=seeded["warehouse_id"],
            quantity=4,
        ),
    )

    with pytest.raises(HTTPException) as exc_info:
        await fulfill_order(
            session=db_session,
            organization_id=seeded["organization_id"],
            order_id=seeded["order_id"],
            user_id=seeded["user_id"],
        )

    assert exc_info.value.status_code == 409
    assert "Reservation quantity does not match" in exc_info.value.detail

    # The failed fulfillment must not change persisted state.
    await db_session.refresh(reservation)

    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )
    order = await db_session.get(Order, seeded["order_id"])

    assert reservation.status == ReservationStatus.ACTIVE
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 4
    assert order.status == "CONFIRMED"

    movement_count = await db_session.scalar(
        select(func.count(InventoryMovement.id)).where(
            InventoryMovement.reference_id == seeded["order_id"],
            InventoryMovement.reference_type == "ORDER",
        )
    )

    assert movement_count == 0


async def test_already_fulfilled_order_cannot_be_fulfilled_again(
    db_session,
    seeded,
):
    reservation = await ReservationService.create(
        db=db_session,
        organization_id=seeded["organization_id"],
        data=ReservationCreate(
            order_id=seeded["order_id"],
            product_id=seeded["product_id"],
            warehouse_id=seeded["warehouse_id"],
            quantity=5,
        ),
    )

    # First fulfillment succeeds.
    await fulfill_order(
        session=db_session,
        organization_id=seeded["organization_id"],
        order_id=seeded["order_id"],
        user_id=seeded["user_id"],
    )

    with pytest.raises(HTTPException) as exc_info:
        await fulfill_order(
            session=db_session,
            organization_id=seeded["organization_id"],
            order_id=seeded["order_id"],
            user_id=seeded["user_id"],
        )

    assert exc_info.value.status_code == 409

    await db_session.refresh(reservation)

    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )

    assert reservation.status == ReservationStatus.FULFILLED
    assert balance.quantity_on_hand == 5
    assert balance.quantity_reserved == 0

    movement_count = await db_session.scalar(
        select(func.count(InventoryMovement.id)).where(
            InventoryMovement.reference_id == seeded["order_id"],
            InventoryMovement.reference_type == "ORDER",
        )
    )

    assert movement_count == 1


async def test_concurrent_orders_cannot_overreserve_same_inventory(
    db_session,
    session_factory,
    seeded,
):
    # Update the seeded order to contain seven units as well.
    first_item = await db_session.get(
        OrderItem,
        seeded["order_item_id"],
    )

    first_item.quantity = 7
    first_item.line_total = Decimal("87.50")

    first_order = await db_session.get(
        Order,
        seeded["order_id"],
    )

    first_order.total_amount = Decimal("87.50")
    # Create a second confirmed order for the same product.
    second_order = Order(
        organization_id=seeded["organization_id"],
        order_number=f"ORD-{uuid4().hex[:8]}",
        status="CONFIRMED",
        total_amount=Decimal("87.50"),
        created_by=seeded["user_id"],
    )

    db_session.add(second_order)
    await db_session.flush()

    second_item = OrderItem(
        organization_id=seeded["organization_id"],
        order_id=second_order.id,
        product_id=seeded["product_id"],
        quantity=7,
        unit_price=Decimal("12.50"),
        line_total=Decimal("87.50"),
    )

    db_session.add(second_item)
    await db_session.commit()

    async def reserve_from_order(order_id):
        async with session_factory() as session:
            try:
                await set_tenant_context(
                    session,
                    seeded["organization_id"],
                )

                reservation = await ReservationService.create(
                    db=session,
                    organization_id=seeded["organization_id"],
                    data=ReservationCreate(
                        order_id=order_id,
                        product_id=seeded["product_id"],
                        warehouse_id=seeded["warehouse_id"],
                        quantity=7,
                    ),
                )
                return reservation

            except HTTPException as exc:
                return exc
    # Both orders request seven units, but only ten units exist.
    results = await asyncio.gather(
        reserve_from_order(seeded["order_id"]),
        reserve_from_order(second_order.id),
    )

    successful = [
        result for result in results
        if not isinstance(result, HTTPException)
    ]

    failed = [
        result for result in results
        if isinstance(result, HTTPException)
    ]

    assert len(successful) == 1
    assert len(failed) == 1

    assert failed[0].status_code == 409
    assert failed[0].detail == "Insufficient available stock"

    # Exactly seven units should be reserved.

    balance = await db_session.get(
        InventoryBalance,
        seeded["balance_id"],
    )
    await db_session.refresh(balance)
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 7

    active_reservations = await db_session.scalar(
        select(func.sum(StockReservation.quantity)).where(
            StockReservation.organization_id == seeded["organization_id"],
            StockReservation.product_id == seeded["product_id"],
            StockReservation.warehouse_id == seeded["warehouse_id"],
            StockReservation.status == ReservationStatus.ACTIVE,
        )
    )

    assert active_reservations == 7
