from openai import AsyncOpenAI

from app.core.config import get_settings


def create_openrouter_client() -> AsyncOpenAI:
    settings = get_settings()

    if not settings.openrouter_api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not configured")

    return AsyncOpenAI(
        base_url=settings.openrouter_api_base,
        api_key=settings.openrouter_api_key,
        max_retries=3,
    )