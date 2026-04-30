"""
app/workers/ocr_worker.py
─────────────────────────
Async RabbitMQ consumer that processes OCR jobs.

Pipeline per message:
  1. Parse JSON message → document_id, object_key
  2. Update DB status to PROCESSING, update Redis cache
  3. Download file bytes from MinIO
  4. Preprocess image(s) (grayscale → resize → denoise → threshold → deskew)
  5. Run OCR via ocr_service (logs raw vs. processed comparison)
  6. Save extracted_text to DB, set status = DONE
  7. Update Redis cache to DONE
  8. ACK the message (NACK + requeue on failure)
"""
import asyncio
import json
import logging

import aio_pika
from aio_pika import IncomingMessage
from sqlalchemy import select

from app.config.settings import get_settings
from app.config.logging_config import setup_logging
from app.models.document import Document, DocumentStatus
from app.services.db_service import get_db_context
from app.services.minio_service import download_file
from app.services.ocr_service import extract_text, extract_ocr_metadata
from app.services.preprocessing_service import DEFAULT_CONFIG
from app.services.parser_service import get_parser_service
from app.services.redis_service import set_status, publish_status_update
import time

logger = logging.getLogger(__name__)

async def publish_update(document_id: str, status: str, message: str, eta_seconds: int):
    """Publish a status update with ETA to Redis Pub/Sub."""
    data = {
        "document_id": document_id,
        "status": status,
        "message": message,
        "event": status,
        "eta_seconds": eta_seconds,
        "timestamp": time.time()
    }
    await publish_status_update(document_id, data)
    await set_status(document_id, status)


async def process_message(message: IncomingMessage) -> None:
    """Handle a single OCR job message."""
    async with message.process(requeue=True):
        body = json.loads(message.body.decode())
        document_id: str = body["document_id"]
        object_key: str = body["object_key"]

        logger.info(
            "Processing OCR job: document_id=%s object_key=%s",
            document_id,
            object_key,
        )

        # ── Transition to PROCESSING ────────────────────────────────────────
        async with get_db_context() as session:
            doc: Document | None = await session.get(Document, document_id)
            if doc is None:
                logger.error("Document not found: %s — skipping.", document_id)
                return

            doc.status = DocumentStatus.PROCESSING
            await session.commit()

        await publish_update(document_id, "upload_received", "Document received, starting processing...", 20)

        # ── Download from MinIO ─────────────────────────────────────────────
        try:
            file_bytes = download_file(object_key)
        except Exception as exc:
            logger.error(
                "Failed to download %s for document %s: %s",
                object_key, document_id, exc,
            )
            await _mark_failed(document_id, str(exc))
            return

        # ── Run OCR (with preprocessing) ─────────────────────────────────────
        try:
            await publish_update(document_id, "processing", "Applying image preprocessing (grayscale, deskew, etc.)...", 15)
            filename = object_key.split("/", 1)[-1]  # strip uuid prefix
            logger.info(
                "Starting preprocessing + OCR for document %s (file: %s)",
                document_id, filename,
            )
            extracted_text = extract_text(
                file_bytes,
                filename=filename,
                config=DEFAULT_CONFIG,   # swap for a custom config when needed
            )
            logger.info(
                "OCR complete for document %s: %d chars extracted (preprocessing applied)",
                document_id, len(extracted_text),
            )
            await publish_update(document_id, "OCR_completed", "Text extraction finished. Starting structured analysis...", 5)
        except Exception as exc:
            logger.error(
                "OCR+preprocessing failed for document %s: %s", document_id, exc
            )
            await _mark_failed(document_id, str(exc))
            return

        # ── Persist results (Text + Structured) ───────────────────────────────
        async with get_db_context() as session:
            doc = await session.get(Document, document_id)
            if doc:
                doc.extracted_text = extracted_text
                
                # ── Step 4.5: Extract OCR Metadata (Bounding Boxes) ───────────
                try:
                    logger.info("Extracting OCR metadata for %s", document_id)
                    ocr_metadata = extract_ocr_metadata(file_bytes, filename=filename)
                    doc.ocr_metadata = ocr_metadata
                    logger.info("OCR metadata extraction complete for %s", document_id)
                except Exception as meta_exc:
                    logger.error("OCR metadata extraction failed (non-fatal): %s", meta_exc)

                # ── Step 5: Structured Data Extraction (LLM) ──────────────────
                try:
                    logger.info("Starting structured data extraction for %s", document_id)
                    parser = get_parser_service()
                    structured = await parser.extract_structured_data(extracted_text)
                    doc.structured_data = structured.model_dump()
                    logger.info("Structured data extraction complete for %s", document_id)
                except Exception as extra_exc:
                    logger.error("Structured extraction failed (non-fatal): %s", extra_exc)
                
                # ── Step 5.5: Generate Summary (LLM) ──────────────────────────
                try:
                    logger.info("Generating AI summary for %s", document_id)
                    from app.services.llm_service import LLMService
                    llm = LLMService()
                    summary = await llm.generate_summary(extracted_text)
                    doc.summary = summary
                    logger.info("AI summary generation complete for %s", document_id)
                except Exception as sum_exc:
                    logger.error("Summary generation failed (non-fatal): %s", sum_exc)

                doc.status = DocumentStatus.DONE
                await session.commit()

        await publish_update(document_id, "extraction_completed", "Structured data extraction complete.", 0)
        await set_status(document_id, DocumentStatus.DONE.value)
        logger.info("Document %s marked as DONE.", document_id)


async def _mark_failed(document_id: str, error_msg: str) -> None:
    """Set document status to FAILED in DB and Redis."""
    async with get_db_context() as session:
        doc: Document | None = await session.get(Document, document_id)
        if doc:
            doc.status = DocumentStatus.FAILED
            doc.error_message = error_msg
            await session.commit()
    
    await publish_update(document_id, "FAILED", f"Extraction failed: {error_msg}", -1)
    await set_status(document_id, DocumentStatus.FAILED.value)
    logger.warning("Document %s marked as FAILED: %s", document_id, error_msg)


async def main() -> None:
    """Entry point — start the RabbitMQ consumer loop."""
    setup_logging()
    settings = get_settings()

    logger.info("OCR Worker starting… Connecting to RabbitMQ at %s", settings.rabbitmq_url)

    connection = await aio_pika.connect_robust(
        settings.rabbitmq_url,
        reconnect_interval=5,
    )
    async with connection:
        channel = await connection.channel()
        await channel.set_qos(prefetch_count=settings.worker_prefetch_count)

        queue = await channel.declare_queue(
            settings.rabbitmq_queue,
            durable=True,
        )

        logger.info(
            "OCR Worker ready. Consuming queue '%s' (prefetch=%d).",
            settings.rabbitmq_queue,
            settings.worker_prefetch_count,
        )

        async with queue.iterator() as queue_iter:
            async for message in queue_iter:
                await process_message(message)


if __name__ == "__main__":
    asyncio.run(main())
