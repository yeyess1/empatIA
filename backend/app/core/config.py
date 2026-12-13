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

    # Chat asistido (POST /api/v1/chat). Sin clave o con CHAT_LLM_ENABLED=false el chat funciona
    # solo con botones y palabras clave (plan B de la demo).
    # Proveedor: Google Gemini (aistudio.google.com). Solo backend, nunca en el frontend.
    GEMINI_API_KEY: str = ""
    CHAT_LLM_ENABLED: bool = True
    # Rápido y barato: ~0,8 s por extracción medida el 13/12/2026. gemini-3.8-flash es más preciso (~4 s).
    LLM_MODEL: str = "gemini-3.5-flash-lite"
    LLM_TIMEOUT_S: float = 10.0

    @property
    def database_url(self) -> str:
        return to_psycopg_url(self.DATABASE_URL)

    @property
    def database_url_direct(self) -> str:
        if not self.DATABASE_URL_DIRECT:
            raise RuntimeError("Falta DATABASE_URL_DIRECT (session pooler) en backend/.env")
        return to_psycopg_url(self.DATABASE_URL_DIRECT)

    @property
    def chat_llm_on(self) -> bool:
        return self.CHAT_LLM_ENABLED and bool(self.GEMINI_API_KEY)

    @property
    def allowed_origins(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
