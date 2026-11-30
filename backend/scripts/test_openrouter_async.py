import asyncio

from app.ai.client import create_openrouter_client
from app.core.config import get_settings


async def main() -> None:
    settings = get_settings()

    models = [
        settings.openrouter_model,
        *settings.openrouter_fallbacks,
    ]

    async with create_openrouter_client() as client:
        response = await client.chat.completions.create(
            model=settings.openrouter_model,
            messages=[
                {
                    "role": "user",
                    "content": "Reply with exactly: StockPilot async AI connection successful",
                }
            ],
            temperature=settings.openrouter_temperature,
            max_tokens=settings.openrouter_max_tokens,
            extra_body={"models": models} if len(models) > 1 else None,
        )

        print(f"Requested model: {settings.openrouter_model}")
        print(f"Served by: {response.model}")
        print(f"Response: {response.choices[0].message.content}")


if __name__ == "__main__":
    asyncio.run(main())