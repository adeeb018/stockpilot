from fastapi import APIRouter
from app.api.v1.routes.auth import router as auth_router
from app.api.v1.routes.health import router as health_router
from app.api.v1.routes.products import router as products_router
from app.api.v1.routes.warehouses import router as warehouses_router
from app.api.v1.routes.inventory import router as inventory_router
from app.api.v1.routes.orders import router as orders_router
from app.api.v1.routes.organizations import router as organizations_router
from app.api.v1.routes.ai import router as ai_router
api_router = APIRouter()
api_router.include_router(health_router, tags=["health"])
api_router.include_router(auth_router)
api_router.include_router(products_router)
api_router.include_router(warehouses_router)
api_router.include_router(inventory_router)
api_router.include_router(orders_router)
api_router.include_router(organizations_router)
api_router.include_router(ai_router)