
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "StockPilot API"
    app_version: str = "0.1.0"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str
    sql_echo: bool = False

    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7

    # Resend email configuration
    resend_api_key: str | None = None
    email_from: str = "StockPilot <onboarding@resend.dev>"

    # Frontend URL where employees accept invitations
    frontend_base_url: str = "http://localhost:5173"


    openrouter_api_key: str | None = None
    openrouter_model: str = "openai/gpt-4o-mini"
    openrouter_fallback_models: str = ""  # comma-separated
    openrouter_temperature: float = 0.2
    openrouter_max_tokens: int = 1024
    openrouter_api_base: str = "https://openrouter.ai/api/v1"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ai_database_url: str | None = None

    cors_allowed_origins: str = "http://localhost:5173"

    @property
    def openrouter_fallbacks(self) -> list[str]:
        return [m.strip() for m in self.openrouter_fallback_models.split(",") if m.strip()]


    @property
    def allowed_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.cors_allowed_origins.split(",")
            if origin.strip()
        ]
@lru_cache
def get_settings() -> Settings:
    return Settings()


