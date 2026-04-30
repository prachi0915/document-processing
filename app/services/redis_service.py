"""
app/services/redis_service.py
─────────────────────────────
Async Redis helpers for caching document processing status.
"""
import logging
from typing import Optional

import redis.asyncio as aioredis

from app.config.settings import get_settings

logger = logging.getLogger(__name__)

_redis_client: Optional[aioredis.Redis] = None

STATUS_PREFIX = "doc:status:"


def _key(document_id: str) -> str:
    return f"{STATUS_PREFIX}{document_id}"


async def get_redis() -> aioredis.Redis:
    """Return (or create) the singleton Redis client."""
    global _redis_client
    if _redis_client is None:
        settings = get_settings()
        _redis_client = aioredis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
        )
        logger.info("Redis client initialised.")
    return _redis_client


async def get_status(document_id: str) -> Optional[str]:
    """Return cached status for a document, or None if not cached."""
    client = await get_redis()
    value = await client.get(_key(document_id))
    logger.debug("Redis GET %s → %s", _key(document_id), value)
    return value


async def set_status(document_id: str, status: str) -> None:
    """Cache document status with configured TTL."""
    settings = get_settings()
    client = await get_redis()
    await client.set(_key(document_id), status, ex=settings.redis_status_ttl)
    logger.debug("Redis SET %s = %s (TTL %ds)", _key(document_id), status, settings.redis_status_ttl)


async def invalidate(document_id: str) -> None:
    """Remove cached status for a document."""
    client = await get_redis()
    await client.delete(_key(document_id))
    logger.debug("Redis DEL %s", _key(document_id))


# ── Real-time Pub/Sub ──────────────────────────────────────────────────

def _channel(document_id: str) -> str:
    return f"channel:doc:status:{document_id}"


async def publish_status_update(document_id: str, data: dict) -> None:
    """Publish a status update event to the document's channel."""
    client = await get_redis()
    import json
    message = json.dumps(data)
    channel = _channel(document_id)
    await client.publish(channel, message)
    logger.debug("Redis PUB %s ← %s", channel, message)


async def subscribe_to_status(document_id: str):
    """Subscribe to a document's status channel and yield messages."""
    client = await get_redis()
    pubsub = client.pubsub()
    channel = _channel(document_id)
    await pubsub.subscribe(channel)
    logger.info("Subscribed to Redis channel: %s", channel)
    
    try:
        async for message in pubsub.listen():
            if message["type"] == "message":
                yield message["data"]
    finally:
        await pubsub.unsubscribe(channel)
        await pubsub.close()
        logger.info("Unsubscribed and closed Redis channel: %s", channel)


async def close_redis() -> None:
    """Close the Redis connection pool gracefully."""
    global _redis_client
    if _redis_client:
        await _redis_client.aclose()
        _redis_client = None
        logger.info("Redis client closed.")
