from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.inventory import LowStockItemResponse
from app.services.inventory_analytics_service import InventoryAnalyticsService


class LowStockTool:
    name = "get_low_stock_products"
    required_permission = "analytics.read"

    @staticmethod
    def _resolve_threshold(entities) -> int:
        """
        Use an explicitly requested integer threshold when available.
        Otherwise preserve the analytics service's default of 10.
        """
        default_threshold = 10

        if entities is None or entities.quantity_value is None:
            return default_threshold

        operator = entities.quantity_operator
        value = entities.quantity_value

        if operator not in {"lt", "lte"}:
            return default_threshold

        if not value.is_integer():
            return default_threshold

        threshold = int(value)

        # Inventory quantities are non-negative integers.
        if operator == "lt":
            threshold -= 1

        return threshold

    async def execute(
        self,
        db: AsyncSession,
        organization_id: UUID,
        permissions: set[str],
        entities=None,
    ) -> dict:
        # Defense in depth: the tool checks permission independently.
        if self.required_permission not in permissions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view inventory analytics",
            )

        if entities and (
            entities.product_names
            or entities.warehouse_names
            or entities.category_names
        ):
            return {
                "tool": self.name,
                "status": "unsupported_filters",
                "message": (
                    "Product, warehouse, and category filters "
                    "are not supported by this tool yet."
                ),
            }

        threshold = self._resolve_threshold(entities)

        rows = await InventoryAnalyticsService.get_low_stock(
            db=db,
            organization_id=organization_id,
            threshold=threshold,
            limit=50,
            offset=0,
        )

        items = [
            LowStockItemResponse.model_validate(row).model_dump(mode="json")
            for row in rows
        ]

        return {
            "tool": self.name,
            "threshold": threshold,
            "count": len(items),
            "items": items,
        }