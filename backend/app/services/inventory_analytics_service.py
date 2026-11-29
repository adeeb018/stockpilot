
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import case, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    InventoryBalance,
    InventoryMovement,
    Product,
    Warehouse,
)


class InventoryAnalyticsService:

    @staticmethod
    async def get_low_stock(
        db: AsyncSession,
        organization_id: UUID,
        threshold: int = 10,
        limit: int = 50,
        offset: int = 0,
    ):
        available_quantity = (
            InventoryBalance.quantity_on_hand
            - InventoryBalance.quantity_reserved
        )

        query = (
            select(
                Product.id.label("product_id"),
                Product.sku,
                Product.name.label("product_name"),
                Warehouse.id.label("warehouse_id"),
                Warehouse.code.label("warehouse_code"),
                Warehouse.name.label("warehouse_name"),
                InventoryBalance.quantity_on_hand,
                InventoryBalance.quantity_reserved,
                available_quantity.label("available_quantity"),
            )
            .join(
                InventoryBalance,
                (
                    InventoryBalance.product_id == Product.id
                )
                & (
                    InventoryBalance.organization_id
                    == Product.organization_id
                ),
            )
            .join(
                Warehouse,
                (
                    Warehouse.id == InventoryBalance.warehouse_id
                )
                & (
                    Warehouse.organization_id
                    == InventoryBalance.organization_id
                ),
            )
            .where(
                Product.organization_id == organization_id,
                Product.is_active.is_(True),
                Warehouse.is_active.is_(True),
                available_quantity <= threshold,
            )
            .order_by(
                available_quantity.asc(),
                Product.name.asc(),
            )
            .limit(limit)
            .offset(offset)
        )

        result = await db.execute(query)
        rows = result.mappings().all()

        return [
            {
                **dict(row),
                "threshold": threshold,
            }
            for row in rows
        ]

    @staticmethod
    async def get_inventory_valuation(
        db: AsyncSession,
        organization_id: UUID,
    ):
        available_quantity = (
            InventoryBalance.quantity_on_hand
            - InventoryBalance.quantity_reserved
        )

        query = (
            select(
                func.count(
                    distinct(InventoryBalance.product_id)
                ).label("total_products"),
                func.count(
                    distinct(InventoryBalance.warehouse_id)
                ).label("total_warehouses"),
                func.coalesce(
                    func.sum(InventoryBalance.quantity_on_hand),
                    0,
                ).label("total_quantity_on_hand"),
                func.coalesce(
                    func.sum(InventoryBalance.quantity_reserved),
                    0,
                ).label("total_quantity_reserved"),
                func.coalesce(
                    func.sum(available_quantity),
                    0,
                ).label("total_available_quantity"),
                func.coalesce(
                    func.sum(
                        InventoryBalance.quantity_on_hand
                        * Product.unit_price
                    ),
                    0,
                ).label("total_on_hand_value"),
                func.coalesce(
                    func.sum(
                        available_quantity * Product.unit_price
                    ),
                    0,
                ).label("total_available_value"),
            )
            .select_from(InventoryBalance)
            .join(
                Product,
                (
                    Product.id == InventoryBalance.product_id
                )
                & (
                    Product.organization_id
                    == InventoryBalance.organization_id
                ),
            )
            .where(
                InventoryBalance.organization_id == organization_id,
                Product.is_active.is_(True),
            )
        )

        result = await db.execute(query)
        row = result.mappings().one()

        return {
            "total_products": row["total_products"],
            "total_warehouses": row["total_warehouses"],
            "total_quantity_on_hand": row["total_quantity_on_hand"],
            "total_quantity_reserved": row["total_quantity_reserved"],
            "total_available_quantity": row["total_available_quantity"],
            "total_on_hand_value": Decimal(
                str(row["total_on_hand_value"])
            ),
            "total_available_value": Decimal(
                str(row["total_available_value"])
            ),
        }

    @staticmethod
    async def get_warehouse_summaries(
        db: AsyncSession,
        organization_id: UUID,
    ):
        available_quantity = (
            InventoryBalance.quantity_on_hand
            - InventoryBalance.quantity_reserved
        )

        query = (
            select(
                Warehouse.id.label("warehouse_id"),
                Warehouse.code.label("warehouse_code"),
                Warehouse.name.label("warehouse_name"),
                func.count(
                    distinct(InventoryBalance.product_id)
                ).label("product_count"),
                func.coalesce(
                    func.sum(InventoryBalance.quantity_on_hand),
                    0,
                ).label("total_quantity_on_hand"),
                func.coalesce(
                    func.sum(InventoryBalance.quantity_reserved),
                    0,
                ).label("total_quantity_reserved"),
                func.coalesce(
                    func.sum(available_quantity),
                    0,
                ).label("total_available_quantity"),
            )
            .select_from(Warehouse)
            .outerjoin(
                InventoryBalance,
                (
                    InventoryBalance.warehouse_id == Warehouse.id
                )
                & (
                    InventoryBalance.organization_id
                    == Warehouse.organization_id
                ),
            )
            .where(
                Warehouse.organization_id == organization_id,
                Warehouse.is_active.is_(True),
            )
            .group_by(
                Warehouse.id,
                Warehouse.code,
                Warehouse.name,
            )
            .order_by(Warehouse.name.asc())
        )

        result = await db.execute(query)
        return [dict(row) for row in result.mappings().all()]

    @staticmethod
    async def get_movement_summary(
        db: AsyncSession,
        organization_id: UUID,
    ):
        quantity_in = func.sum(
            case(
                (
                    InventoryMovement.quantity_delta > 0,
                    InventoryMovement.quantity_delta,
                ),
                else_=0,
            )
        )

        quantity_out = func.sum(
            case(
                (
                    InventoryMovement.quantity_delta < 0,
                    -InventoryMovement.quantity_delta,
                ),
                else_=0,
            )
        )

        query = (
            select(
                InventoryMovement.movement_type,
                func.count(InventoryMovement.id).label(
                    "movement_count"
                ),
                func.coalesce(quantity_in, 0).label("quantity_in"),
                func.coalesce(quantity_out, 0).label("quantity_out"),
                func.coalesce(
                    func.sum(InventoryMovement.quantity_delta),
                    0,
                ).label("net_quantity_delta"),
            )
            .where(
                InventoryMovement.organization_id == organization_id,
            )
            .group_by(InventoryMovement.movement_type)
            .order_by(InventoryMovement.movement_type.asc())
        )

        result = await db.execute(query)
        rows = result.mappings().all()

        return {
            "total_movements": sum(
                row["movement_count"] for row in rows
            ),
            "movement_types": [
                dict(row) for row in rows
            ],
        }

    @staticmethod
    async def get_product_stock(
        db: AsyncSession,
        organization_id: UUID,
        product_id: UUID,
    ):
        product_result = await db.execute(
            select(Product).where(
                Product.id == product_id,
                Product.organization_id == organization_id,
                Product.is_active.is_(True),
            )
        )

        product = product_result.scalar_one_or_none()

        if product is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Product not found or inactive",
            )

        available_quantity = (
            InventoryBalance.quantity_on_hand
            - InventoryBalance.quantity_reserved
        )

        query = (
            select(
                Warehouse.id.label("warehouse_id"),
                Warehouse.code.label("warehouse_code"),
                Warehouse.name.label("warehouse_name"),
                InventoryBalance.quantity_on_hand,
                InventoryBalance.quantity_reserved,
                available_quantity.label("available_quantity"),
            )
            .select_from(InventoryBalance)
            .join(
                Warehouse,
                (
                    Warehouse.id == InventoryBalance.warehouse_id
                )
                & (
                    Warehouse.organization_id
                    == InventoryBalance.organization_id
                ),
            )
            .where(
                InventoryBalance.organization_id == organization_id,
                InventoryBalance.product_id == product_id,
                Warehouse.is_active.is_(True),
            )
            .order_by(Warehouse.name.asc())
        )

        result = await db.execute(query)
        warehouse_rows = [
            dict(row)
            for row in result.mappings().all()
        ]

        total_on_hand = sum(
            row["quantity_on_hand"] for row in warehouse_rows
        )
        total_reserved = sum(
            row["quantity_reserved"] for row in warehouse_rows
        )

        return {
            "product_id": product.id,
            "sku": product.sku,
            "product_name": product.name,
            "unit_price": product.unit_price,
            "total_quantity_on_hand": total_on_hand,
            "total_quantity_reserved": total_reserved,
            "total_available_quantity": total_on_hand - total_reserved,
            "warehouses": warehouse_rows,
        }
