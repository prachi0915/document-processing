"""
app/graphql_schema/types.py
───────────────────────────
Strawberry type definitions shared by queries and mutations.
"""
import strawberry
from enum import Enum
from typing import Optional
from datetime import datetime


@strawberry.enum
class StatusEnum(Enum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    DONE = "DONE"
    FAILED = "FAILED"


@strawberry.type
class DocumentType:
    id: str
    filename: str
    object_key: str
    content_type: Optional[str] = None
    status: StatusEnum
    extracted_text: Optional[str] = None
    ocr_metadata: Optional[strawberry.scalars.JSON] = None
    structured_data: Optional[strawberry.scalars.JSON] = None
    summary: Optional[str] = None
    error_message: Optional[str] = None
    user_id: Optional[str] = None
    relevance_score: Optional[float] = 0.0
    created_at: datetime
    updated_at: datetime

    @strawberry.field
    def presigned_url(self) -> str:
        from app.services.minio_service import get_presigned_url
        return get_presigned_url(self.object_key)


@strawberry.type
class UploadResponse:
    """Returned immediately after a successful upload."""
    id: str
    filename: str
    status: StatusEnum
    message: str
    batch_id: Optional[str] = None

@strawberry.type
class StatusCount:
    status: str
    count: int

@strawberry.type
class TopEntity:
    name: str
    count: int

@strawberry.type
class DailyTrend:
    date: str
    count: int

@strawberry.type
class AnalyticsSummary:
    total_documents: int
    status_distribution: list[StatusCount]
    avg_processing_time: float # in seconds
    top_medicines: list[TopEntity]
    top_products: list[TopEntity]
    daily_trends: list[DailyTrend]

@strawberry.type
class UserType:
    id: str
    username: str
    email: str
    role: str
    created_at: datetime
    created_by: Optional[str] = None
    updated_by: Optional[str] = None

@strawberry.type
class AuthPayload:
    token: str
    user: UserType
    message: str
