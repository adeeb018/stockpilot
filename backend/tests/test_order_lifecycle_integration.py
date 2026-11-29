from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import InventoryBalance, Order, StockReservation
from app.models.inventory import ReservationStatus
from app.schemas.order import OrderCreate, OrderItemCreate
from app.schemas.reservations import ReservationCreate
from app.services.order_service import create_order, confirm_order, cancel_order, get_order, list_orders
from app.services.reservation_service import ReservationService


@pytest.mark.asyncio
async def test_order_creation_uses_catalog_price_and_aggregates_duplicate_lines(db_session, seeded):
    response = await create_order(
        db_session, seeded["organization_id"], seeded["user_id"],
        OrderCreate(
            order_number=f"NEW-{uuid4().hex[:8]}",
            items=[
                OrderItemCreate(product_id=seeded["product_id"], quantity=2),
                OrderItemCreate(product_id=seeded["product_id"], quantity=3),
            ],
        ),
    )
    assert response["status"] == "DRAFT"
    assert response["total_amount"] == Decimal("62.50")
    assert len(response["items"]) == 1
    assert response["items"][0].quantity == 5


@pytest.mark.asyncio
async def test_order_cannot_be_created_with_another_tenants_product(db_session, seeded):
    from app.models import Organization

    other = Organization(name="Other", slug=f"other-{uuid4().hex[:8]}")
    db_session.add(other)
    await db_session.commit()
    with pytest.raises(HTTPException) as exc:
        await create_order(
            db_session, other.id, seeded["user_id"],
            OrderCreate(
                order_number=f"X-{uuid4().hex[:8]}",
                items=[OrderItemCreate(product_id=seeded["product_id"], quantity=1)],
            ),
        )
    assert exc.value.status_code == 400


@pytest.mark.asyncio
async def test_confirm_draft_order_and_reject_second_confirmation(db_session, seeded):
    from app.services.order_service import create_order

    created = await create_order(
        db_session, seeded["organization_id"], seeded["user_id"],
        OrderCreate(
            order_number=f"CONF-{uuid4().hex[:8]}",
            items=[OrderItemCreate(product_id=seeded["product_id"], quantity=1)],
        ),
    )
    confirmed = await confirm_order(db_session, seeded["organization_id"], created["id"])
    assert confirmed.status == "CONFIRMED"
    with pytest.raises(HTTPException) as exc:
        await confirm_order(db_session, seeded["organization_id"], created["id"])
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_cancel_releases_all_active_reservations(db_session, seeded):
    reservation = await ReservationService.create(
        db_session, seeded["organization_id"],
        ReservationCreate(
            order_id=seeded["order_id"], product_id=seeded["product_id"],
            warehouse_id=seeded["warehouse_id"], quantity=3,
        ),
    )
    cancelled = await cancel_order(
        db_session, seeded["organization_id"], seeded["order_id"]
    )
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    await db_session.refresh(reservation)
    assert cancelled.status == "CANCELLED"
    assert balance.quantity_reserved == 0
    assert reservation.status == ReservationStatus.RELEASED


@pytest.mark.asyncio
async def test_order_read_and_list_are_tenant_scoped(db_session, seeded):
    from app.models import Organization

    order = await get_order(db_session, seeded["organization_id"], seeded["order_id"])
    assert order["id"] == seeded["order_id"]

    other = Organization(name="Other", slug=f"other-{uuid4().hex[:8]}")
    db_session.add(other)
    await db_session.commit()
    with pytest.raises(HTTPException) as exc:
        await get_order(db_session, other.id, seeded["order_id"])
    assert exc.value.status_code == 404

    listing = await list_orders(db_session, other.id)
    assert listing["total"] == 0
