
from sqlalchemy.ext.asyncio import create_async_engine, AsyncEngine

from app.core.config import get_settings

from functools import lru_cache

from sqlalchemy.ext.asyncio import AsyncEngine


@lru_cache(maxsize=1)
def get_ai_database_engine() -> AsyncEngine:
    return create_ai_database_engine()


def create_ai_database_engine() -> AsyncEngine:
    settings = get_settings()

    if not settings.ai_database_url:
        raise RuntimeError(
            "AI_DATABASE_URL is not configured"
        )

    return create_async_engine(
        settings.ai_database_url,
        pool_pre_ping=True,
        pool_size=3,
        max_overflow=2,
    )
