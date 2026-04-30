"""
app/services/minio_service.py
─────────────────────────────
MinIO (S3-compatible) service: bucket bootstrap, file upload & download.
"""
import io
import logging
from typing import BinaryIO

from datetime import timedelta
from minio import Minio
from minio.error import S3Error

from app.config.settings import get_settings

logger = logging.getLogger(__name__)


def _get_client(endpoint: str | None = None, region: str | None = None) -> Minio:
    settings = get_settings()
    return Minio(
        endpoint=endpoint or settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
        region=region,
    )


def ensure_bucket() -> None:
    """Create the default bucket if it does not exist."""
    settings = get_settings()
    client = _get_client()
    bucket = settings.minio_bucket
    try:
        if not client.bucket_exists(bucket):
            client.make_bucket(bucket)
            logger.info("Created MinIO bucket: %s", bucket)
        else:
            logger.debug("MinIO bucket already exists: %s", bucket)
    except S3Error as exc:
        logger.error("Failed to ensure MinIO bucket: %s", exc)
        raise


def upload_file(
    object_key: str,
    data: bytes,
    content_type: str = "application/octet-stream",
) -> str:
    """
    Upload bytes to MinIO.

    Returns the object key on success.
    """
    settings = get_settings()
    client = _get_client()
    stream = io.BytesIO(data)
    try:
        client.put_object(
            bucket_name=settings.minio_bucket,
            object_name=object_key,
            data=stream,
            length=len(data),
            content_type=content_type,
        )
        logger.info("Uploaded object %s (%d bytes)", object_key, len(data))
        return object_key
    except S3Error as exc:
        logger.error("Failed to upload object %s: %s", object_key, exc)
        raise


def download_file(object_key: str) -> bytes:
    """Download an object from MinIO and return its raw bytes."""
    settings = get_settings()
    client = _get_client()
    try:
        response = client.get_object(
            bucket_name=settings.minio_bucket,
            object_name=object_key,
        )
        data = response.read()
        logger.info("Downloaded object %s (%d bytes)", object_key, len(data))
        return data
    except S3Error as exc:
        logger.error("Failed to download object %s: %s", object_key, exc)
        raise
    finally:
        response.close()
        response.release_conn()


def get_presigned_url(object_key: str, expires_delta: int = 3600) -> str:
    """Generate a presigned GET URL that is accessible from the browser."""
    settings = get_settings()
    
    # Use public endpoint for signing if available, otherwise fallback to internal.
    signing_endpoint = settings.minio_endpoint
    if settings.minio_public_url:
        # Strip protocol and trailing slashes for the Minio client constructor
        signing_endpoint = settings.minio_public_url.replace("http://", "").replace("https://", "").split("/")[0]

    # Use us-east-1 as default region to skip auto-discovery connections
    client = _get_client(endpoint=signing_endpoint, region="us-east-1")
    
    try:
        # Use the official SDK method for presigned GET URLs
        url = client.presigned_get_object(
            bucket_name=settings.minio_bucket,
            object_name=object_key,
            expires=timedelta(seconds=expires_delta),
        )
        logger.info("Generated presigned URL for %s (via: %s)", object_key, signing_endpoint)
        return url
    except Exception as exc:
        logger.error("Critical failure generating presigned URL for %s: %s", object_key, exc)
        # Fallback to internal URL if everything else fails (to prevent API crash)
        internal_client = _get_client()
        return internal_client.presigned_get_object(
            bucket_name=settings.minio_bucket,
            object_name=object_key,
            expires=timedelta(seconds=expires_delta),
        )

def delete_file(object_key: str) -> bool:
    """Permanently delete an object from MinIO."""
    settings = get_settings()
    client = _get_client()
    try:
        client.remove_object(
            bucket_name=settings.minio_bucket,
            object_name=object_key,
        )
        logger.info("Deleted object %s from bucket %s", object_key, settings.minio_bucket)
        return True
    except S3Error as exc:
        logger.error("Failed to delete object %s: %s", object_key, exc)
        return False
