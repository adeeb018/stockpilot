from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime


class OrderFulfillmentResponse(BaseModel):
    id: UUID
    order_number: str
    status: str
    total_amount: Decimal
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OrderItemCreate(BaseModel):
    product_id: UUID
    quantity: int = Field(gt=0)


class OrderCreate(BaseModel):
    order_number: str = Field(min_length=1, max_length=50)
    items: list[OrderItemCreate] = Field(min_length=1)


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    product_id: UUID
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderResponse(BaseModel):
    id: UUID
    organization_id: UUID
    order_number: str
    status: str
    total_amount: Decimal
    created_by: UUID | None
    items: list[OrderItemResponse]

    model_config = ConfigDict(from_attributes=True)


class OrderListItemResponse(BaseModel):
    id: UUID
    order_number: str
    status: str
    total_amount: Decimal
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OrderListResponse(BaseModel):
    items: list[OrderListItemResponse]
    total: int
    limit: int
    offset: int