"""
app/routes/hasura_webhooks.py
─────────────────────────────
REST endpoints consumed by Hasura:
  - Event triggers (document insert → dispatch OCR)
  - JWT validation webhook
  - REST file upload (Hasura can't handle multipart)
"""
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Request, HTTPException, UploadFile, File, Depends, Header
from pydantic import BaseModel

from app.models.document import Document, DocumentStatus
from app.services.db_service import AsyncSessionFactory
from app.services.minio_service import upload_file
from app.services.rabbitmq_service import publish_ocr_job
from app.services.redis_service import set_status
from app.services.auth_service import decode_access_token
from app.config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

router = APIRouter(prefix="/api", tags=["Hasura Webhooks"])


# ── Hasura Event Trigger: document inserted ──────────────────────────────────

class HasuraEventPayload(BaseModel):
    """Shape of a Hasura event trigger payload (simplified)."""
    class Event(BaseModel):
        class Data(BaseModel):
            class Row(BaseModel):
                id: str
                object_key: str
                status: Optional[str] = None
            new: Optional[Row] = None
            old: Optional[Row] = None
        data: Data
        op: str  # INSERT, UPDATE, DELETE
    event: Event
    table: dict
    id: Optional[str] = None


@router.post("/webhooks/document-inserted")
async def on_document_inserted(request: Request):
    """
    Called by Hasura when a new document row is inserted.
    Dispatches an OCR job to RabbitMQ if the document is PENDING.
    """
    # Verify the webhook secret (Hasura sends this in a header)
    webhook_secret = request.headers.get("x-hasura-admin-secret", "")
    if webhook_secret != settings.hasura_admin_secret:
        raise HTTPException(status_code=403, detail="Unauthorized webhook call")

    body = await request.json()
    logger.info("Hasura event trigger received: %s", body.get("id", "unknown"))

    try:
        event = body.get("event", {})
        new_data = event.get("data", {}).get("new", {})
        doc_id = new_data.get("id")
        object_key = new_data.get("object_key")
        status = new_data.get("status", "PENDING")

        if not doc_id or not object_key:
            logger.warning("Missing document data in event payload")
            return {"success": False, "message": "Missing document data"}

        if status == "PENDING":
            await set_status(doc_id, DocumentStatus.PENDING.value)
            await publish_ocr_job(document_id=doc_id, object_key=object_key)
            logger.info("OCR job dispatched for document %s via Hasura event trigger", doc_id)

        return {"success": True, "document_id": doc_id}

    except Exception as exc:
        logger.error("Failed to process Hasura event: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


# ── REST File Upload (for Hasura Actions) ────────────────────────────────────

@router.post("/upload")
async def rest_upload(
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
):
    """
    REST-based file upload endpoint.
    Hasura Actions can call this to handle multipart file uploads.
    Also usable directly from the frontend when Hasura is the primary API.
    """
    # Extract user from JWT
    user_id = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
        payload = decode_access_token(token)
        if payload:
            user_id = payload.get("sub")

    content = await file.read()
    filename = file.filename or "upload"
    content_type = file.content_type or "application/octet-stream"

    doc_id = str(uuid.uuid4())
    batch_id = str(uuid.uuid4())
    object_key = f"{doc_id}/{filename}"

    # Upload to MinIO
    upload_file(object_key=object_key, data=content, content_type=content_type)

    # Create DB record
    document = Document(
        id=doc_id,
        filename=filename,
        object_key=object_key,
        content_type=content_type,
        status=DocumentStatus.PENDING,
        batch_id=batch_id,
        user_id=user_id,
    )
    async with AsyncSessionFactory() as session:
        session.add(document)
        await session.commit()

    # Dispatch OCR job
    await set_status(doc_id, DocumentStatus.PENDING.value)
    await publish_ocr_job(document_id=doc_id, object_key=object_key)

    return {
        "id": doc_id,
        "filename": filename,
        "status": "PENDING",
        "batch_id": batch_id,
        "message": "Document uploaded for OCR processing.",
    }


# ── Hasura Auth Webhook (JWT validation) ─────────────────────────────────────

@router.get("/webhooks/auth")
async def auth_webhook(authorization: Optional[str] = Header(None)):
    """
    Hasura calls this to validate JWT tokens and extract session variables.
    Returns x-hasura-role and x-hasura-user-id for permission evaluation.
    """
    if not authorization or not authorization.startswith("Bearer "):
        # No token → anonymous role
        return {
            "X-Hasura-Role": "anonymous",
        }

    token = authorization.split(" ")[1]
    payload = decode_access_token(token)

    if not payload:
        return {
            "X-Hasura-Role": "anonymous",
        }

    user_id = payload.get("sub", "")
    role = payload.get("role", "user")

    return {
        "X-Hasura-User-Id": user_id,
        "X-Hasura-Role": role,
    }
