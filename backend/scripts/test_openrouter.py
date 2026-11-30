from openai import OpenAI, APIStatusError, APIConnectionError

from app.core.config import get_settings  # adjust import


def main() -> None:
    settings = get_settings()

    if not settings.openrouter_api_key:
        print("❌ OPENROUTER_API_KEY is not set in .env")
        return

    client = OpenAI(
        base_url=settings.openrouter_api_base,
        api_key=settings.openrouter_api_key,
        max_retries=3,  # SDK retries 429/5xx with backoff
    )

    # Primary model first, then fallbacks, tried in order by OpenRouter
    models = [settings.openrouter_model, *settings.openrouter_fallbacks]

    try:
        response = client.chat.completions.create(
            model=models[0],
            messages=[{"role": "user", "content": "Reply with exactly: connection ok"}],
            temperature=0,
            max_tokens=50,
            extra_body={"models": models} if len(models) > 1 else None,
        )
        print(f"Requested: {models[0]}")
        print(f"Served by: {response.model}")
        print(f"Response:  {(response.choices[0].message.content or '').strip()}")
        print("✅ OpenRouter connection successful")
    except APIStatusError as e:
        print(f"❌ API error {e.status_code}: {e.message}")
    except APIConnectionError as e:
        print(f"❌ Connection error: {e}")


if __name__ == "__main__":
    main()