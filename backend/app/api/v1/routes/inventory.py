from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_db, require_permission
from app.schemas.inventory import (
    InventoryAdjustmentCreate,
    InventoryBalanceResponse,
    InventoryMovementResponse,
)

from app.services.inventory_service import InventoryService


from app.schemas.reservations import (
    ReservationCreate,
    ReservationResponse,
)
from app.services.reservation_service import ReservationService

from app.schemas.inventory import (
    InventoryTransferCreate,
    InventoryTransferResponse,
)

from app.services.inventory_transfer_service import InventoryTransferService


from app.schemas.inventory import (
    LowStockItemResponse,
    InventoryValuationResponse,
    WarehouseInventorySummaryResponse,
    InventoryMovementSummaryResponse,
    ProductStockReportResponse,
)

from app.services.inventory_analytics_service import (
    InventoryAnalyticsService,
)

router = APIRouter(prefix="/inventory", tags=["Inventory"])


@router.post("/adjustments", status_code=201)
async def adjust_inventory(
    data: InventoryAdjustmentCreate,
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.adjust")),
):
    return await InventoryService.adjust_stock(
        db=db,
        organization_id=context.organization.id,
        user_id=context.user.id,
        data=data,
    )


@router.get("/balances", response_model=list[InventoryBalanceResponse])
async def get_inventory_balances(
    warehouse_id: UUID | None = None,
    product_id: UUID | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.read")),
):
    return await InventoryService.get_balances(
        db=db,
        organization_id=context.organization.id,
        warehouse_id=warehouse_id,
        product_id=product_id,
        limit=limit,
        offset=offset,
    )


@router.get("/movements", response_model=list[InventoryMovementResponse])
async def get_inventory_movements(
    product_id: UUID | None = None,
    warehouse_id: UUID | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.read")),
):
    return await InventoryService.get_movements(
        db=db,
        organization_id=context.organization.id,
        product_id=product_id,
        warehouse_id=warehouse_id,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/reservations",
    response_model=ReservationResponse,
    status_code=201,
)
async def create_reservation(
    data: ReservationCreate,
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.reserve")),
):
    return await ReservationService.create(
        db=db,
        organization_id=context.organization.id,
        data=data,
    )

@router.post(
    "/reservations/{reservation_id}/release",
    response_model=ReservationResponse,
)
async def release_reservation(
    reservation_id: UUID,
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.reserve")),
):
    return await ReservationService.release(
        db=db,
        organization_id=context.organization.id,
        reservation_id=reservation_id,
    )


@router.post(
    "/transfers",
    response_model=InventoryTransferResponse,
    status_code=201,
)
async def transfer_inventory(
    data: InventoryTransferCreate,
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("inventory.adjust")),
):
    return await InventoryTransferService.transfer_stock(
        db=db,
        organization_id=context.organization.id,
        user_id=context.user.id,
        data=data,
    )


@router.get(
    "/analytics/low-stock",
    response_model=list[LowStockItemResponse],
)
async def get_low_stock_report(
    threshold: int = Query(default=10, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("analytics.read")),
):
    return await InventoryAnalyticsService.get_low_stock(
        db=db,
        organization_id=context.organization.id,
        threshold=threshold,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/analytics/valuation",
    response_model=InventoryValuationResponse,
)
async def get_inventory_valuation(
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("analytics.read")),
):
    return await InventoryAnalyticsService.get_inventory_valuation(
        db=db,
        organization_id=context.organization.id,
    )


@router.get(
    "/analytics/warehouses",
    response_model=list[WarehouseInventorySummaryResponse],
)
async def get_warehouse_inventory_summaries(
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("analytics.read")),
):
    return await InventoryAnalyticsService.get_warehouse_summaries(
        db=db,
        organization_id=context.organization.id,
    )


@router.get(
    "/analytics/movements",
    response_model=InventoryMovementSummaryResponse,
)
async def get_inventory_movement_summary(
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("analytics.read")),
):
    return await InventoryAnalyticsService.get_movement_summary(
        db=db,
        organization_id=context.organization.id,
    )


@router.get(
    "/analytics/products/{product_id}/stock",
    response_model=ProductStockReportResponse,
)
async def get_product_stock_report(
    product_id: UUID,
    db: AsyncSession = Depends(get_db),
    context=Depends(require_permission("analytics.read")),
):
    return await InventoryAnalyticsService.get_product_stock(
        db=db,
        organization_id=context.organization.id,
        product_id=product_id,
    )

