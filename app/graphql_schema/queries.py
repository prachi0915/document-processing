"""
app/graphql_schema/queries.py
─────────────────────────────
GraphQL queries: fetch a single document or list all documents.
Document status is served from Redis cache when available.
"""
import logging
from typing import List, Optional

from sqlalchemy import select, func, text, String
import strawberry
from strawberry.types import Info

from app.graphql_schema.types import DocumentType, StatusEnum, UserType, AnalyticsSummary, StatusCount, TopEntity, DailyTrend
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.graphql_schema.permissions import IsAuthenticated, IsAdmin
from app.services.db_service import AsyncSessionFactory
from app.services.redis_service import get_status

logger = logging.getLogger(__name__)


def _to_gql(doc: Document) -> DocumentType:
    # doc.status can be a DocumentStatus enum OR a plain string (e.g. from Redis)
    raw_status = getattr(doc.status, 'value', doc.status)
    return DocumentType(
        id=doc.id,
        filename=doc.filename,
        object_key=doc.object_key,
        content_type=doc.content_type,
        status=StatusEnum(raw_status),
        extracted_text=doc.extracted_text,
        ocr_metadata=doc.ocr_metadata,
        structured_data=doc.structured_data,
        summary=doc.summary,
        error_message=doc.error_message,
        user_id=doc.user_id,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


@strawberry.type
class Query:


    @strawberry.field(
        description="Fetch current logged in user profile.",
        permission_classes=[IsAuthenticated]
    )
    async def me(self, info: Info) -> UserType:
        user = info.context.user
        return UserType(
            id=user.id, username=user.username, 
            email=user.email, role=user.role,
            created_at=user.created_at
        )

    @strawberry.field(
        description="List all users in the system (Admin Only).",
        permission_classes=[IsAdmin]
    )
    async def list_users(self) -> List[UserType]:
        async with AsyncSessionFactory() as session:
            stmt = select(User).order_by(User.created_at.desc())
            result = await session.execute(stmt)
            users = result.scalars().all()
            return [
                UserType(
                    id=u.id, username=u.username, email=u.email, 
                    role=u.role, created_at=u.created_at,
                    created_by=u.created_by, updated_by=u.updated_by
                ) for u in users
            ]

    @strawberry.field(
        description="Fetch a single document by ID.",
        permission_classes=[IsAuthenticated]
    )
    async def get_document(self, document_id: str) -> Optional[DocumentType]:
        async with AsyncSessionFactory() as session:
            doc: Optional[Document] = await session.get(Document, document_id)
            if doc is None:
                return None

            # Override status from Redis cache if available.
            # get_status() returns a plain string — convert back to enum.
            cached_status = await get_status(doc.id)
            if cached_status:
                try:
                    doc.status = DocumentStatus(cached_status)
                except ValueError:
                    pass  # Unknown status string — keep DB value

            return _to_gql(doc)

    @strawberry.field(
        description="List all documents (newest first).",
        permission_classes=[IsAuthenticated]
    )
    async def list_documents(
        self,
        limit: int = 20,
        offset: int = 0,
    ) -> List[DocumentType]:
        async with AsyncSessionFactory() as session:
            result = await session.execute(
                select(Document)
                .order_by(Document.created_at.desc())
                .limit(limit)
                .offset(offset)
            )
            docs = result.scalars().all()
            return [_to_gql(d) for d in docs]

    @strawberry.field(
        description="Search documents across text, fields, and filenames.",
        permission_classes=[IsAuthenticated]
    )
    async def search_documents(
        self,
        query: str,
        limit: int = 20,
        offset: int = 0,
    ) -> List[DocumentType]:
        if not query.strip():
            return await self.list_documents(limit, offset)

        async with AsyncSessionFactory() as session:
            # Postgres TSVector + Trigram Search logic
            search_query_str = query.strip()
            
            # 1. Full-Text Search Rank
            # 2. Trigram Similarity for fuzzy matching
            # We combine them into a 'relevance' column
            stmt = (
                select(
                    Document,
                    func.ts_rank_cd(
                        func.to_tsvector('english', Document.filename + ' ' + func.coalesce(Document.extracted_text, '')),
                        func.plainto_tsquery('english', search_query_str)
                    ).label('fes_rank'),
                    func.similarity(
                        func.coalesce(Document.structured_data.op('->>')('name'), ''), 
                        search_query_str
                    ).label('name_sim'),
                    func.similarity(
                        func.cast(Document.structured_data.op('->>')('medicines'), String),
                        search_query_str
                    ).label('med_sim')
                )
                .where(
                    (func.to_tsvector('english', Document.filename + ' ' + func.coalesce(Document.extracted_text, ''))
                     .op('@@')(func.plainto_tsquery('english', search_query_str))) |
                    (Document.structured_data.op('->>')('name').op('%')(search_query_str)) |
                    (Document.filename.ilike(f'%{search_query_str}%'))
                )
                .order_by(text('fes_rank DESC, name_sim DESC, med_sim DESC'))
                .limit(limit)
                .offset(offset)
            )

            result = await session.execute(stmt)
            rows = result.all()
            
            gql_docs = []
            for row in rows:
                doc, rank, name_sim, med_sim = row
                g = _to_gql(doc)
                # Combine scores into relevance_score
                g.relevance_score = float(rank or 0) + float(name_sim or 0) * 0.5 + float(med_sim or 0) * 0.5
                gql_docs.append(g)
            
            return gql_docs
    @strawberry.field(
        description="Fetch comprehensive system analytics and trends.",
        permission_classes=[IsAuthenticated]
    )
    async def get_analytics(self) -> AnalyticsSummary:
        from app.services.analytics_service import get_analytics_summary
        data = await get_analytics_summary()
        
        # Map to GQL types
        return AnalyticsSummary(
            total_documents=data["total_documents"],
            status_distribution=[StatusCount(**s) for s in data["status_distribution"]],
            avg_processing_time=data["avg_processing_time"],
            top_medicines=[TopEntity(**m) for m in data["top_medicines"]],
            top_products=[TopEntity(**p) for p in data["top_products"]],
            daily_trends=[DailyTrend(**d) for d in data["daily_trends"]]
        )

    @strawberry.field(
        description="Fetch status of all documents in a specific batch.",
        permission_classes=[IsAuthenticated]
    )
    async def get_batch_status(self, batch_id: str) -> List[DocumentType]:
        async with AsyncSessionFactory() as session:
            stmt = select(Document).where(Document.batch_id == batch_id).order_by(Document.created_at.asc())
            result = await session.execute(stmt)
            docs = result.scalars().all()
            return [_to_gql(d) for d in docs]
