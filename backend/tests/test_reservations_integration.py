import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.models import InventoryBalance, StockReservation, Warehouse
from app.models.inventory import ReservationStatus
from app.schemas.reservations import ReservationCreate
from app.services.reservation_service import ReservationService
from app.services.reservation_expiration_service import expire_reservations


def reservation_payload(seeded, quantity=2):
    return ReservationCreate(
        order_id=seeded["order_id"], product_id=seeded["product_id"],
        warehouse_id=seeded["warehouse_id"], quantity=quantity,
    )


@pytest.mark.asyncio
async def test_create_reservation_updates_reserved_quantity(db_session, seeded):
    reservation = await ReservationService.create(
        db_session, seeded["organization_id"], reservation_payload(seeded, 3)
    )
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    assert reservation.status == ReservationStatus.ACTIVE
    assert balance.quantity_reserved == 3


@pytest.mark.asyncio
async def test_cannot_create_reservation_for_inactive_warehouse(db_session, seeded):
    warehouse = await db_session.get(Warehouse, seeded["warehouse_id"])
    warehouse.is_active = False
    await db_session.commit()

    with pytest.raises(HTTPException) as exc:
        await ReservationService.create(
            db_session, seeded["organization_id"], reservation_payload(seeded)
        )
    assert exc.value.status_code == 409
    assert exc.value.detail == "Cannot create reservation for an inactive warehouse"


@pytest.mark.asyncio
async def test_existing_reservation_can_be_released_after_warehouse_deactivation(db_session, seeded):
    reservation = await ReservationService.create(
        db_session, seeded["organization_id"], reservation_payload(seeded, 3)
    )
    warehouse = await db_session.get(Warehouse, seeded["warehouse_id"])
    warehouse.is_active = False
    await db_session.commit()

    released = await ReservationService.release(
        db_session, seeded["organization_id"], reservation.id
    )
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    assert released.status == ReservationStatus.RELEASED
    assert balance.quantity_reserved == 0


@pytest.mark.asyncio
async def test_reservation_cannot_exceed_order_item_quantity(db_session, seeded):
    await ReservationService.create(
        db_session, seeded["organization_id"], reservation_payload(seeded, 4)
    )
    with pytest.raises(HTTPException) as exc:
        await ReservationService.create(
            db_session, seeded["organization_id"], reservation_payload(seeded, 2)
        )
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_concurrent_reservations_cannot_over_reserve_order(session_factory, seeded):
    async def reserve():
        async with session_factory() as session:
            try:
                await ReservationService.create(
                    session, seeded["organization_id"], reservation_payload(seeded, 4)
                )
                return "created"
            except HTTPException as exc:
                return exc.status_code

    results = await asyncio.gather(reserve(), reserve())
    assert results.count("created") == 1
    assert results.count(409) == 1
    async with session_factory() as session:
        reservations = (await session.execute(select(StockReservation))).scalars().all()
        balance = (await session.execute(select(InventoryBalance))).scalar_one()
        assert sum(r.quantity for r in reservations if r.status == ReservationStatus.ACTIVE) == 4
        assert balance.quantity_reserved == 4


@pytest.mark.asyncio
async def test_expiration_releases_reserved_stock(db_session, seeded):
    reservation = await ReservationService.create(
        db_session, seeded["organization_id"], reservation_payload(seeded, 2)
    )
    reservation.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    await db_session.commit()

    expired_count = await expire_reservations(db_session)
    balance = await db_session.get(InventoryBalance, seeded["balance_id"])
    await db_session.refresh(reservation)
    assert expired_count == 1
    assert reservation.status == ReservationStatus.EXPIRED
    assert balance.quantity_reserved == 0


@pytest.mark.asyncio
async def test_cross_tenant_order_is_not_reservable(db_session, seeded):
    from uuid import uuid4
    from app.models import Organization

    other = Organization(name="Other", slug=f"other-{uuid4().hex[:8]}")
    db_session.add(other)
    await db_session.commit()
    with pytest.raises(HTTPException) as exc:
        await ReservationService.create(
            db_session, other.id, reservation_payload(seeded)
        )
    assert exc.value.status_code == 404
