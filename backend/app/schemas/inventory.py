from datetime import datetime
from uuid import UUID

from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class InventoryAdjustmentCreate(BaseModel):
    product_id: UUID
    warehouse_id: UUID
    quantity_delta: int = Field(
        description="Positive to add stock, negative to remove stock",
        ne=0,
    )


class InventoryBalanceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    product_id: UUID
    warehouse_id: UUID
    quantity_on_hand: int
    quantity_reserved: int


class InventoryMovementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    product_id: UUID
    warehouse_id: UUID
    movement_type: str
    quantity_delta: int
    reference_type: str | None
    reference_id: UUID | None
    created_by: UUID
    created_at: datetime


class InventoryTransferCreate(BaseModel):
    product_id: UUID
    source_warehouse_id: UUID
    destination_warehouse_id: UUID
    quantity: int = Field(gt=0)


class InventoryTransferResponse(BaseModel):
    transfer_id: UUID
    organization_id: UUID
    product_id: UUID
    source_warehouse_id: UUID
    destination_warehouse_id: UUID
    quantity: int
    source_movement_id: UUID
    destination_movement_id: UUID


class LowStockItemResponse(BaseModel):
    product_id: UUID
    sku: str
    product_name: str
    warehouse_id: UUID
    warehouse_code: str
    warehouse_name: str
    quantity_on_hand: int
    quantity_reserved: int
    available_quantity: int
    threshold: int


class InventoryValuationResponse(BaseModel):
    total_products: int
    total_warehouses: int
    total_quantity_on_hand: int
    total_quantity_reserved: int
    total_available_quantity: int
    total_on_hand_value: Decimal
    total_available_value: Decimal


class WarehouseInventorySummaryResponse(BaseModel):
    warehouse_id: UUID
    warehouse_code: str
    warehouse_name: str
    product_count: int
    total_quantity_on_hand: int
    total_quantity_reserved: int
    total_available_quantity: int


class MovementTypeSummaryResponse(BaseModel):
    movement_type: str
    movement_count: int
    quantity_in: int
    quantity_out: int
    net_quantity_delta: int


class InventoryMovementSummaryResponse(BaseModel):
    total_movements: int
    movement_types: list[MovementTypeSummaryResponse]


class ProductWarehouseStockResponse(BaseModel):
    warehouse_id: UUID
    warehouse_code: str
    warehouse_name: str
    quantity_on_hand: int
    quantity_reserved: int
    available_quantity: int


class ProductStockReportResponse(BaseModel):
    product_id: UUID
    sku: str
    product_name: str
    unit_price: Decimal
    total_quantity_on_hand: int
    total_quantity_reserved: int
    total_available_quantity: int
    warehouses: list[ProductWarehouseStockResponse]

