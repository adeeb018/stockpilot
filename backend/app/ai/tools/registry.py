from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.tools.inventory_tools import LowStockTool


class ToolRegistry:
    def __init__(self, db: AsyncSession):
        self.db = db

        # Explicit allowlist: only registered tools can execute.
        self.tools = {
            "LOW_STOCK": LowStockTool(),
        }

    async def execute(
        self,
        intent: str,
        organization_id: UUID,
        permissions: set[str],
        entities=None,
    ) -> dict:
        tool = self.tools.get(intent)

        if tool is None:
            raise HTTPException(
                status_code=status.HTTP_501_NOT_IMPLEMENTED,
                detail=f"No tool is currently available for intent: {intent}",
            )

        return await tool.execute(
            db=self.db,
            organization_id=organization_id,
            permissions=permissions,
            entities=entities,
        )