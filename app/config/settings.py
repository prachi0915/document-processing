"""
app/config/settings.py
──────────────────────
Centralised configuration loaded from environment variables / .env file.
All services read their connection details exclusively from this module.
"""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Application ────────────────────────────────────────────────────────
    app_env: str = "development"
    app_debug: bool = False
    app_log_level: str = "INFO"

    # ── PostgreSQL ─────────────────────────────────────────────────────────
    database_url: str = (
        "postgresql+asyncpg://docuser:docpassword@localhost:5432/docdb"
    )

    # ── MinIO ──────────────────────────────────────────────────────────────
    minio_endpoint: str = "localhost:9000"
    minio_public_url: str | None = None
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "documents"
    minio_secure: bool = False

    # ── RabbitMQ ───────────────────────────────────────────────────────────
    rabbitmq_url: str = "amqp://guest:guest@localhost:5672/"
    rabbitmq_queue: str = "ocr_jobs"

    # ── Redis ──────────────────────────────────────────────────────────────
    redis_url: str = "redis://localhost:6379/0"
    redis_status_ttl: int = 3600  # seconds

    # ── OCR Configuration ──────────────────────────────────────────────────
    local_ocr_engine: str = "TESSERACT"  # "TESSERACT" or "PADDLE"
    paddle_lang: str = "en"
    tesseract_lang: str = "eng"

    # ── Worker ─────────────────────────────────────────────────────────────
    worker_prefetch_count: int = 1

    # ── LLM Extraction ─────────────────────────────────────────────────────
    llm_api_key: str | None = None
    llm_model: str = "gpt-4-turbo"  # OpenAI default
    
    xai_api_key: str | None = None
    xai_model: str = "grok-beta"   # Grok default

    groq_api_key: str | None = None
    groq_model: str = "llama-3.3-70b-versatile" # Groq default
    
    # ── Security ──────────────────────────────────────────────────────────
    jwt_secret: str = "supersecret_change_me_in_production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440 # 24 hours

    # ── Hasura ────────────────────────────────────────────────────────────
    hasura_admin_secret: str = "hasura_admin_secret"
    hasura_graphql_url: str = "http://hasura:8080/v1/graphql"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings singleton."""
    return Settings()
