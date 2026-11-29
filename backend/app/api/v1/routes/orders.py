from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_context
from app.db.session import get_db
from app.schemas.order import OrderFulfillmentResponse
from app.services.order_fulfillment_service import fulfill_order
from app.api.dependencies import require_permission
from app.schemas.order import OrderCreate, OrderResponse
from app.services.order_service import create_order
from fastapi import Query

from app.schemas.order import OrderListResponse, OrderResponse
from app.services.order_service import list_orders, get_order

from app.services.order_service import confirm_order

from app.services.order_service import cancel_order

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post(
    "/{order_id}/fulfill",
    response_model=OrderFulfillmentResponse,
)
async def fulfill_order_endpoint(
    order_id: UUID,
    context=Depends(require_permission("order.fulfill")),
    session: AsyncSession = Depends(get_db),
):
    order = await fulfill_order(
        session=session,
        organization_id=context.organization.id,
        order_id=order_id,
        user_id=context.user.id,
    )

    return order

@router.post(
    "",
    response_model=OrderResponse,
    status_code=201,
)
async def create_order_endpoint(
    payload: OrderCreate,
    context=Depends(require_permission("order.create")),
    session: AsyncSession = Depends(get_db),
):
    return await create_order(
        session=session,
        organization_id=context.organization.id,
        user_id=context.user.id,
        payload=payload,
    )

@router.get("", response_model=OrderListResponse)
async def list_orders_endpoint(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=50),
    context=Depends(require_permission("order.read")),
    session: AsyncSession = Depends(get_db),
):
    return await list_orders(
        session=session,
        organization_id=context.organization.id,
        limit=limit,
        offset=offset,
        status=status,
        search=search,
    )


@router.get("/{order_id}", response_model=OrderResponse)
async def get_order_endpoint(
    order_id: UUID,
    context=Depends(require_permission("order.read")),
    session: AsyncSession = Depends(get_db),
):
    return await get_order(
        session=session,
        organization_id=context.organization.id,
        order_id=order_id,
    )

@router.post(
    "/{order_id}/confirm",
    response_model=OrderFulfillmentResponse,
)
async def confirm_order_endpoint(
    order_id: UUID,
    context=Depends(require_permission("order.confirm")),
    session: AsyncSession = Depends(get_db),
):
    return await confirm_order(
        session=session,
        organization_id=context.organization.id,
        order_id=order_id,
    )

@router.post(
    "/{order_id}/cancel",
    response_model=OrderFulfillmentResponse,
)
async def cancel_order_endpoint(
    order_id: UUID,
    context=Depends(require_permission("order.cancel")),
    session: AsyncSession = Depends(get_db),
):
    return await cancel_order(
        session=session,
        organization_id=context.organization.id,
        order_id=order_id,
    )