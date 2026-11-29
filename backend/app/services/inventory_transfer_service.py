
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    InventoryBalance,
    InventoryMovement,
    Product,
    Warehouse,
)
from app.schemas.inventory import InventoryTransferCreate


class InventoryTransferService:

    @staticmethod
    async def transfer_stock(
        db: AsyncSession,
        organization_id: UUID,
        user_id: UUID,
        data: InventoryTransferCreate,
    ):
        try:
            # 1. Prevent transfers within the same warehouse.
            if data.source_warehouse_id == data.destination_warehouse_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Source and destination warehouses must be different",
                )

            # 2. Validate that the product belongs to this organization.
            product_result = await db.execute(
                select(Product).where(
                    Product.id == data.product_id,
                    Product.organization_id == organization_id,
                    Product.is_active.is_(True),
                )
            )

            if product_result.scalar_one_or_none() is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Product not found or inactive",
                )

            # 3. Validate both warehouses belong to this organization
            # and are active.
            warehouse_result = await db.execute(
                select(Warehouse).where(
                    Warehouse.id.in_(
                        [
                            data.source_warehouse_id,
                            data.destination_warehouse_id,
                        ]
                    ),
                    Warehouse.organization_id == organization_id,
                    Warehouse.is_active.is_(True),
                )
            )

            warehouses = warehouse_result.scalars().all()
            warehouse_ids = {warehouse.id for warehouse in warehouses}

            if (
                data.source_warehouse_id not in warehouse_ids
                or data.destination_warehouse_id not in warehouse_ids
            ):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Source or destination warehouse not found or inactive",
                )

            # 4. Ensure the destination balance row exists.
            # Concurrent inserts are handled by the unique constraint.
            insert_destination_balance = (
                insert(InventoryBalance)
                .values(
                    organization_id=organization_id,
                    product_id=data.product_id,
                    warehouse_id=data.destination_warehouse_id,
                    quantity_on_hand=0,
                    quantity_reserved=0,
                )
                .on_conflict_do_nothing(
                    index_elements=[
                        InventoryBalance.warehouse_id,
                        InventoryBalance.product_id,
                    ]
                )
            )

            await db.execute(insert_destination_balance)

            # 5. Lock both balance rows in a deterministic order.
            # This prevents opposite-direction transfers from acquiring
            # the same pair of locks in different orders.
            balance_result = await db.execute(
                select(InventoryBalance)
                .where(
                    InventoryBalance.organization_id == organization_id,
                    InventoryBalance.product_id == data.product_id,
                    InventoryBalance.warehouse_id.in_(
                        [
                            data.source_warehouse_id,
                            data.destination_warehouse_id,
                        ]
                    ),
                )
                .order_by(InventoryBalance.warehouse_id)
                .with_for_update()
            )

            balances = balance_result.scalars().all()

            balances_by_warehouse = {
                balance.warehouse_id: balance
                for balance in balances
            }

            source_balance = balances_by_warehouse.get(
                data.source_warehouse_id
            )
            destination_balance = balances_by_warehouse.get(
                data.destination_warehouse_id
            )

            if source_balance is None or destination_balance is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Unable to initialize inventory balances",
                )

            # 6. Only unreserved stock can be transferred.
            available_quantity = (
                source_balance.quantity_on_hand
                - source_balance.quantity_reserved
            )

            if available_quantity < data.quantity:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Insufficient available stock for transfer",
                )

            # 7. Update both balances.
            source_balance.quantity_on_hand -= data.quantity
            destination_balance.quantity_on_hand += data.quantity

            # 8. Create a shared reference ID for both ledger entries.
            transfer_id = uuid4()

            source_movement = InventoryMovement(
                organization_id=organization_id,
                product_id=data.product_id,
                warehouse_id=data.source_warehouse_id,
                movement_type="TRANSFER_OUT",
                quantity_delta=-data.quantity,
                reference_type="INVENTORY_TRANSFER",
                reference_id=transfer_id,
                created_by=user_id,
            )

            destination_movement = InventoryMovement(
                organization_id=organization_id,
                product_id=data.product_id,
                warehouse_id=data.destination_warehouse_id,
                movement_type="TRANSFER_IN",
                quantity_delta=data.quantity,
                reference_type="INVENTORY_TRANSFER",
                reference_id=transfer_id,
                created_by=user_id,
            )

            db.add_all(
                [
                    source_movement,
                    destination_movement,
                ]
            )

            # 9. Commit both balance updates and both movements together.
            await db.commit()

            return {
                "transfer_id": transfer_id,
                "organization_id": organization_id,
                "product_id": data.product_id,
                "source_warehouse_id": data.source_warehouse_id,
                "destination_warehouse_id": data.destination_warehouse_id,
                "quantity": data.quantity,
                "source_movement_id": source_movement.id,
                "destination_movement_id": destination_movement.id,
            }

        except HTTPException:
            await db.rollback()
            raise

        except Exception:
            await db.rollback()
            raise
