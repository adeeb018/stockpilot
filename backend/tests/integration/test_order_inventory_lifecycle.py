
from sqlalchemy import select

from app.models import InventoryBalance, InventoryMovement, Order
from app.models.inventory import ReservationStatus
from app.schemas.reservations import ReservationCreate
from app.services.order_fulfillment_service import fulfill_order
from app.services.reservation_service import ReservationService


async def test_reserve_and_fulfill_order_inventory(db_session, seeded):
    organization_id = seeded["organization_id"]
    user_id = seeded["user_id"]
    order_id = seeded["order_id"]
    product_id = seeded["product_id"]
    warehouse_id = seeded["warehouse_id"]

    # 1. Verify the initial inventory.
    balance = await db_session.scalar(
        select(InventoryBalance).where(
            InventoryBalance.organization_id == organization_id,
            InventoryBalance.warehouse_id == warehouse_id,
            InventoryBalance.product_id == product_id,
        )
    )

    assert balance is not None
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 0

    # 2. Reserve five units for the confirmed order.
    reservation = await ReservationService.create(
        db=db_session,
        organization_id=organization_id,
        data=ReservationCreate(
            order_id=order_id,
            product_id=product_id,
            warehouse_id=warehouse_id,
            quantity=5,
        ),
    )

    assert reservation.status == ReservationStatus.ACTIVE
    assert reservation.quantity == 5

    await db_session.refresh(balance)

    # Reservation must not reduce physical stock.
    assert balance.quantity_on_hand == 10
    assert balance.quantity_reserved == 5

    # 3. Fulfill the order.
    await fulfill_order(
        session=db_session,
        organization_id=organization_id,
        order_id=order_id,
        user_id=user_id,
    )

    await db_session.refresh(balance)

    # 4. Verify the inventory balance after fulfillment.
    assert balance.quantity_on_hand == 5
    assert balance.quantity_reserved == 0

    # 5. Verify the order status.
    order = await db_session.get(Order, order_id)

    assert order is not None
    assert order.status == "FULFILLED"

    # 6. Verify that the reservation was fulfilled.
    await db_session.refresh(reservation)
    assert reservation.status == ReservationStatus.FULFILLED

    # 7. Verify the inventory movement ledger.
    movement = await db_session.scalar(
        select(InventoryMovement).where(
            InventoryMovement.organization_id == organization_id,
            InventoryMovement.reference_type == "ORDER",
            InventoryMovement.reference_id == order_id,
            InventoryMovement.product_id == product_id,
            InventoryMovement.warehouse_id == warehouse_id,
        )
    )

    assert movement is not None
    assert movement.quantity_delta == -5
    assert movement.created_by == user_id

    movement_type = getattr(movement.movement_type, "value", movement.movement_type)
    assert movement_type == "FULFILLMENT"
