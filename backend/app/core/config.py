import json
import secrets
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, loaded from the environment or a .env file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"

    # Empty by default so development works without setup; get_settings() refuses
    # to run with a generated key when environment == "production".
    secret_key: str = ""
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440  # 24 hours

    database_url: str = "sqlite:///./hektar.db"

    # Kept as a string: pydantic-settings JSON-decodes list-typed fields before
    # any validator runs, which would reject a plain comma-separated value.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> List[str]:
        """Allowed origins, accepting either a JSON array or a comma-separated list."""
        raw = self.cors_origins.strip()
        if not raw:
            return []
        if raw.startswith("["):
            return [str(origin).strip() for origin in json.loads(raw)]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()

    if not settings.secret_key:
        if settings.is_production:
            raise RuntimeError(
                "SECRET_KEY must be set when ENVIRONMENT=production. "
                "Generate one with: openssl rand -hex 32"
            )
        # Ephemeral development key: tokens are invalidated on every restart.
        settings.secret_key = secrets.token_hex(32)

    return settings
