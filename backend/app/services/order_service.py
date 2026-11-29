from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Order, OrderItem, Product
from app.schemas.order import OrderCreate


async def create_order(
    session: AsyncSession,
    organization_id: UUID,
    user_id: UUID,
    payload: OrderCreate,
) -> dict:
    try:
        # 1. Validate product IDs and aggregate duplicate product lines.
        requested_quantities: dict[UUID, int] = {}

        for item in payload.items:
            requested_quantities[item.product_id] = (
                requested_quantities.get(item.product_id, 0)
                + item.quantity
            )

        # 2. Fetch products belonging to this organization.
        result = await session.execute(
            select(Product).where(
                Product.organization_id == organization_id,
                Product.id.in_(requested_quantities.keys()),
                Product.is_active.is_(True),
            )
        )

        products = {
            product.id: product
            for product in result.scalars().all()
        }

        # 3. Ensure every requested product exists and is active.
        if len(products) != len(requested_quantities):
            raise HTTPException(
                status_code=400,
                detail="One or more products are invalid or inactive",
            )

        # 4. Create the order.
        order = Order(
            organization_id=organization_id,
            order_number=payload.order_number,
            status="DRAFT",
            total_amount=Decimal("0.00"),
            created_by=user_id,
        )

        session.add(order)
        await session.flush()

        total_amount = Decimal("0.00")
        response_items = []

        # 5. Create order items using database product prices.
        for product_id, quantity in requested_quantities.items():
            product = products[product_id]

            unit_price = Decimal(product.unit_price).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )

            line_total = (unit_price * quantity).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )

            order_item = OrderItem(
                organization_id=organization_id,
                order_id=order.id,
                product_id=product_id,
                quantity=quantity,
                unit_price=unit_price,
                line_total=line_total,
            )

            session.add(order_item)

            total_amount += line_total

            response_items.append(
                {
                    "id": None,  # Populated after flush below.
                    "product_id": product_id,
                    "quantity": quantity,
                    "unit_price": unit_price,
                    "line_total": line_total,
                }
            )

        # 6. Update the order total.
        order.total_amount = total_amount.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        await session.flush()

        # 7. Build the response after item IDs are generated.
        result = await session.execute(
            select(OrderItem).where(
                OrderItem.organization_id == organization_id,
                OrderItem.order_id == order.id,
            )
        )

        saved_items = result.scalars().all()

        response = {
            "id": order.id,
            "organization_id": order.organization_id,
            "order_number": order.order_number,
            "status": order.status,
            "total_amount": order.total_amount,
            "created_by": order.created_by,
            "items": saved_items,
        }

        await session.commit()

        return response

    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(
            status_code=409,
            detail="Order number already exists or database constraint violated",
        ) from exc

    except Exception:
        await session.rollback()
        raise

from sqlalchemy import func, select


async def list_orders(
    session: AsyncSession,
    organization_id: UUID,
    limit: int = 20,
    offset: int = 0,
    status: str | None = None,
    search: str | None = None,
):
    filters = [
        Order.organization_id == organization_id,
    ]

    if status:
        filters.append(Order.status == status)

    if search:
        filters.append(Order.order_number.ilike(f"%{search}%"))

    # Total matching orders.
    count_result = await session.execute(
        select(func.count(Order.id)).where(*filters)
    )
    total = count_result.scalar_one()

    # Paginated orders.
    result = await session.execute(
        select(Order)
        .where(*filters)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(limit)
        .offset(offset)
    )

    return {
        "items": result.scalars().all(),
        "total": total,
        "limit": limit,
        "offset": offset,
    }


async def get_order(
    session: AsyncSession,
    organization_id: UUID,
    order_id: UUID,
):
    result = await session.execute(
        select(Order).where(
            Order.id == order_id,
            Order.organization_id == organization_id,
        )
    )

    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    item_result = await session.execute(
        select(OrderItem).where(
            OrderItem.organization_id == organization_id,
            OrderItem.order_id == order_id,
        ).order_by(OrderItem.id)
    )

    return {
        "id": order.id,
        "organization_id": order.organization_id,
        "order_number": order.order_number,
        "status": order.status,
        "total_amount": order.total_amount,
        "created_by": order.created_by,
        "items": item_result.scalars().all(),
    }


async def confirm_order(
    session: AsyncSession,
    organization_id: UUID,
    order_id: UUID,
) -> Order:

    try:
        # 1. Lock the order.
        result = await session.execute(
            select(Order)
            .where(
                Order.id == order_id,
                Order.organization_id == organization_id,
            )
            .with_for_update()
        )

        order = result.scalar_one_or_none()

        if order is None:
            raise HTTPException(
                status_code=404,
                detail="Order not found",
            )

        if order.status != "DRAFT":
            raise HTTPException(
                status_code=409,
                detail="Only draft orders can be confirmed",
            )

        # 2. Fetch order items.
        result = await session.execute(
            select(OrderItem)
            .where(
                OrderItem.organization_id == organization_id,
                OrderItem.order_id == order_id,
            )
        )

        order_items = result.scalars().all()

        if not order_items:
            raise HTTPException(
                status_code=409,
                detail="Cannot confirm an empty order",
            )

        # 3. Verify all products are still active.
        product_ids = {item.product_id for item in order_items}

        result = await session.execute(
            select(Product.id).where(
                Product.organization_id == organization_id,
                Product.id.in_(product_ids),
                Product.is_active.is_(True),
            )
        )

        active_product_ids = set(result.scalars().all())

        if active_product_ids != product_ids:
            raise HTTPException(
                status_code=409,
                detail="One or more products are inactive",
            )

        # 4. Change order status.
        order.status = "CONFIRMED"

        await session.commit()
        await session.refresh(order)

        return order

    except Exception:
        await session.rollback()
        raise

from collections import defaultdict

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Order,
    StockReservation,
    InventoryBalance,
)
from app.models.inventory import ReservationStatus


async def cancel_order(
    session: AsyncSession,
    organization_id: UUID,
    order_id: UUID,
) -> Order:

    try:
        # 1. Lock the order.
        result = await session.execute(
            select(Order)
            .where(
                Order.id == order_id,
                Order.organization_id == organization_id,
            )
            .with_for_update()
        )

        order = result.scalar_one_or_none()

        if order is None:
            raise HTTPException(
                status_code=404,
                detail="Order not found",
            )

        if order.status not in ("DRAFT", "CONFIRMED"):
            raise HTTPException(
                status_code=409,
                detail="This order cannot be cancelled",
            )

        # 2. Lock all active reservations belonging to this order.
        result = await session.execute(
            select(StockReservation)
            .where(
                StockReservation.organization_id == organization_id,
                StockReservation.order_id == order_id,
                StockReservation.status == ReservationStatus.ACTIVE,
            )
            .order_by(StockReservation.id)
            .with_for_update()
        )

        reservations = result.scalars().all()

        # 3. Aggregate reserved quantities by inventory balance.
        quantities = defaultdict(int)

        for reservation in reservations:
            key = (
                reservation.organization_id,
                reservation.warehouse_id,
                reservation.product_id,
            )

            quantities[key] += reservation.quantity

        # 4. Lock balances in deterministic order.
        balances = {}

        for key in sorted(
            quantities,
            key=lambda value: tuple(str(part) for part in value),
        ):
            org_id, warehouse_id, product_id = key

            result = await session.execute(
                select(InventoryBalance)
                .where(
                    InventoryBalance.organization_id == org_id,
                    InventoryBalance.warehouse_id == warehouse_id,
                    InventoryBalance.product_id == product_id,
                )
                .with_for_update()
            )

            balance = result.scalar_one_or_none()

            if balance is None:
                raise HTTPException(
                    status_code=409,
                    detail="Inventory balance not found",
                )

            if balance.quantity_reserved < quantities[key]:
                raise HTTPException(
                    status_code=409,
                    detail="Reserved inventory is inconsistent",
                )

            balances[key] = balance

        # 5. Release reserved inventory.
        for key, quantity in quantities.items():
            balances[key].quantity_reserved -= quantity

        # 6. Mark reservations as released.
        for reservation in reservations:
            reservation.status = ReservationStatus.RELEASED

        # 7. Cancel the order.
        order.status = "CANCELLED"

        # 8. Commit all changes atomically.
        await session.commit()
        await session.refresh(order)

        return order

    except Exception:
        await session.rollback()
        raise