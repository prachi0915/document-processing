"""
main.py
───────
FastAPI application factory.
Registers all routers, configures lifespan events (DB tables, MinIO bucket).
"""
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config.logging_config import setup_logging
from app.config.settings import get_settings
from app.routes.graphql_route import graphql_router
from app.routes.websocket_route import router as ws_router
from app.services.db_service import create_all_tables
from app.services.minio_service import ensure_bucket
from app.services.redis_service import close_redis

# Initialise logging before anything else
setup_logging()
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application startup / shutdown lifecycle."""
    logger.info("Starting up AI Document Processing API …")

    # Ensure PostgreSQL tables exist (non-fatal — DB may not be ready yet)
    try:
        await create_all_tables()
    except Exception as exc:
        logger.warning("DB table creation skipped (PostgreSQL not available): %s", exc)

    # Ensure MinIO bucket exists (non-fatal)
    try:
        ensure_bucket()
    except Exception as exc:
        logger.warning("MinIO bucket creation skipped (MinIO not available): %s", exc)

    logger.info("Startup complete. API ready at http://0.0.0.0:8000")
    yield  # ── App is running ────────────────────────────────────────────────

    # Graceful shutdown
    logger.info("Shutting down …")
    await close_redis()
    logger.info("Shutdown complete.")


def create_app() -> FastAPI:
    app = FastAPI(
        title="AI Document Processing API",
        description=(
            "Upload documents for OCR processing via GraphQL. "
            "Track processing in real-time via WebSocket."
        ),
        version="1.0.0",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # ── CORS ───────────────────────────────────────────────────────────────────
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Routers ────────────────────────────────────────────────────────────────
    app.include_router(graphql_router, prefix="/graphql")
    app.include_router(ws_router)

    # ── Hasura webhook endpoints ───────────────────────────────────────────────
    from app.routes.hasura_webhooks import router as hasura_router
    app.include_router(hasura_router)

    # ── Health check ───────────────────────────────────────────────────────────
    @app.get("/health", tags=["Health"])
    async def health_check() -> dict:
        return {"status": "ok", "env": settings.app_env}

    return app


app = create_app()
