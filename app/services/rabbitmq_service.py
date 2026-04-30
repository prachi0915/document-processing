"""
app/services/rabbitmq_service.py
────────────────────────────────
Async RabbitMQ publisher using aio_pika.
Publishes OCR job messages that the worker consumes.
"""
import json
import logging
from typing import Optional

import aio_pika
from aio_pika import DeliveryMode, Message

from app.config.settings import get_settings

logger = logging.getLogger(__name__)


async def publish_ocr_job(document_id: str, object_key: str) -> None:
    """
    Publish a JSON OCR job message to the configured RabbitMQ queue.

    Message schema:
        {
            "document_id": "<uuid>",
            "object_key": "<minio-object-key>"
        }
    """
    settings = get_settings()

    connection = await aio_pika.connect_robust(settings.rabbitmq_url)
    async with connection:
        channel = await connection.channel()

        queue = await channel.declare_queue(
            settings.rabbitmq_queue,
            durable=True,  # survives broker restarts
        )

        payload = json.dumps(
            {"document_id": document_id, "object_key": object_key}
        ).encode()

        message = Message(
            body=payload,
            delivery_mode=DeliveryMode.PERSISTENT,
            content_type="application/json",
        )

        await channel.default_exchange.publish(
            message,
            routing_key=settings.rabbitmq_queue,
        )

        logger.info(
            "Published OCR job: document_id=%s object_key=%s",
            document_id,
            object_key,
        )
