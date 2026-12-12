"""Configuración de la app leída de variables de entorno (backend/.env en local, Vercel en producción)."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


def to_psycopg_url(url: str) -> str:
    """Normaliza el esquema a `postgresql+psycopg://` (Supabase entrega `postgresql://`)."""
    for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App: transaction pooler (6543). Alembic/scripts: session pooler (5432), no va a Vercel.
    DATABASE_URL: str
    DATABASE_URL_DIRECT: str | None = None

    SUPABASE_URL: str = ""
    SUPABASE_PUBLISHABLE_KEY: str = ""
    SUPABASE_SECRET_KEY: str = ""

    ALLOWED_ORIGINS: str = "http://localhost:3000"

    HMAC_SECRET: str = ""
    ENCRYPTION_KEY: str = ""

    @property
    def database_url(self) -> str:
        return to_psycopg_url(self.DATABASE_URL)

    @property
    def database_url_direct(self) -> str:
        if not self.DATABASE_URL_DIRECT:
            raise RuntimeError("Falta DATABASE_URL_DIRECT (session pooler) en backend/.env")
        return to_psycopg_url(self.DATABASE_URL_DIRECT)

    @property
    def allowed_origins(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
