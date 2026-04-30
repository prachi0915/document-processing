"""
app/services/db_service.py
──────────────────────────
SQLAlchemy engine + session factory.

Driver strategy:
  - On Windows (local dev) → psycopg2-binary (sync, pre-compiled wheel).
    SQLAlchemy wraps it transparently in async contexts via greenlet.
  - On Linux / Docker → asyncpg (pure async, faster, requires gcc).

The DATABASE_URL in .env selects the driver:
  postgresql+psycopg2://...  (Windows / local)
  postgresql+asyncpg://...   (Linux / Docker)
"""
import logging
import sys
from contextlib import asynccontextmanager
from typing import AsyncGenerator
import anyio.to_thread

from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import sessionmaker

from app.config.settings import get_settings
from app.models.base import Base

logger = logging.getLogger(__name__)
settings = get_settings()

_IS_PSYCOPG2 = "psycopg2" in settings.database_url


def _make_engine():
    """Return the appropriate engine based on the configured driver."""
    if _IS_PSYCOPG2:
        # Synchronous engine — wrapped by SQLAlchemy for async compatibility
        return create_engine(
            settings.database_url,
            echo=settings.app_debug,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=20,
        )
    else:
        return create_async_engine(
            settings.database_url,
            echo=settings.app_debug,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=20,
        )


_engine = _make_engine()


async def create_all_tables() -> None:
    """Create database tables on startup."""
    if _IS_PSYCOPG2:
        with _engine.begin() as conn:
            Base.metadata.create_all(conn)
    else:
        async with _engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    logger.info("Database tables ensured.")


# ── Session factories ──────────────────────────────────────────────────────────

if _IS_PSYCOPG2:
    # Synchronous session wrapped in a simple async shim
    from sqlalchemy.orm import Session as SyncSession

    _SyncSessionFactory = sessionmaker(bind=_engine, expire_on_commit=False, autoflush=False)

    class _FakeAsyncSession:
        """Minimal async-compatible shim around synchronous SQLAlchemy Session."""

        def __init__(self):
            self._session: SyncSession = _SyncSessionFactory()

        async def get(self, model, pk):
            return await anyio.to_thread.run_sync(self._session.get, model, pk)

        async def execute(self, stmt):
            return await anyio.to_thread.run_sync(self._session.execute, stmt)

        async def delete(self, obj):
            await anyio.to_thread.run_sync(self._session.delete, obj)

        def add(self, obj):
            self._session.add(obj)

        async def commit(self):
            await anyio.to_thread.run_sync(self._session.commit)

        async def rollback(self):
            await anyio.to_thread.run_sync(self._session.rollback)

        async def close(self):
            await anyio.to_thread.run_sync(self._session.close)

        # __aenter__ MUST be async so `async with` awaits it correctly
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc_val, exc_tb):
            if exc_type:
                await self.rollback()
            else:
                await self.commit()
            await self.close()

    class AsyncSessionFactory:
        """Context manager that returns a _FakeAsyncSession."""

        def __call__(self):
            return _FakeAsyncSession()

    AsyncSessionFactory = AsyncSessionFactory()  # type: ignore[assignment]

else:
    AsyncSessionFactory = async_sessionmaker(
        bind=_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )


@asynccontextmanager
async def get_db_context() -> AsyncGenerator:
    """Context manager for DB access (used in worker and services)."""
    session = AsyncSessionFactory()
    try:
        yield session
        await session.commit()
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()


async def get_db():
    """FastAPI dependency: yields a DB session."""
    async with get_db_context() as session:
        yield session
