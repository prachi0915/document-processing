"""
app/graphql_schema/mutations.py
───────────────────────────────
GraphQL mutations:
  - uploadDocument: accept a file upload, store in MinIO, persist metadata
    in PostgreSQL, and dispatch an OCR job via RabbitMQ.
"""
import logging
import uuid
from typing import Optional

import strawberry
from strawberry.file_uploads import Upload
from strawberry.types import Info

from app.graphql_schema.types import StatusEnum, UploadResponse
from app.models.document import Document, DocumentStatus
from app.services.db_service import AsyncSessionFactory
from app.services.minio_service import upload_file, delete_file
from app.services.rabbitmq_service import publish_ocr_job
from app.services.redis_service import set_status
from app.services.auth_service import get_password_hash, verify_password, create_access_token
from app.graphql_schema.types import StatusEnum, UploadResponse, AuthPayload, UserType
from app.models.user import User, UserRole
from app.graphql_schema.permissions import IsAuthenticated, IsAdmin
from sqlalchemy import select

logger = logging.getLogger(__name__)


@strawberry.type
class Mutation:
    @strawberry.mutation(description="Authenticate user and return JWT.")
    async def login(self, username: str, password: str) -> AuthPayload:
        async with AsyncSessionFactory() as session:
            stmt = select(User).where(User.username == username)
            result = await session.execute(stmt)
            user = result.scalar_one_or_none()
            
            if not user or not verify_password(password, user.hashed_password):
                raise Exception("Invalid username or password.")
            
            token = create_access_token(data={"sub": user.id, "role": user.role})
            return AuthPayload(
                token=token,
                user=UserType(
                    id=user.id, username=user.username, 
                    email=user.email, role=user.role,
                    created_at=user.created_at
                ),
                message="Successfully logged in."
            )

    @strawberry.mutation(description="Register a new user (Open for now).")
    async def register(self, username: str, email: str, password: str, role: str = "user") -> AuthPayload:
        # Restriction: Only allow 'user' or 'admin' strings
        if role not in [UserRole.ADMIN, UserRole.USER]:
            role = UserRole.USER

        async with AsyncSessionFactory() as session:
            # Check exist
            stmt = select(User).where((User.username == username) | (User.email == email))
            result = await session.execute(stmt)
            if result.scalar_one_or_none():
                raise Exception("Username or email already exists.")

            new_user = User(
                username=username,
                email=email,
                hashed_password=get_password_hash(password),
                role=role
            )
            session.add(new_user)
            await session.commit()
            
            token = create_access_token(data={"sub": new_user.id, "role": new_user.role})
            return AuthPayload(
                token=token,
                user=UserType(
                    id=new_user.id, username=new_user.username, 
                    email=new_user.email, role=new_user.role,
                    created_at=new_user.created_at
                ),
                message="Successfully registered."
            )

    @strawberry.mutation(
        description="Provision a new user account (Admin Only).",
        permission_classes=[IsAdmin]
    )
    async def admin_create_user(
        self, 
        info: Info,
        username: str, 
        email: str, 
        password: str, 
        role: str = "user"
    ) -> AuthPayload:
        current_admin = info.context.user
        
        async with AsyncSessionFactory() as session:
            # Check exist
            stmt = select(User).where((User.username == username) | (User.email == email))
            result = await session.execute(stmt)
            if result.scalar_one_or_none():
                raise Exception("Username or email already exists.")

            new_user = User(
                username=username,
                email=email,
                hashed_password=get_password_hash(password),
                role=role,
                created_by=current_admin.id
            )
            session.add(new_user)
            await session.commit()
            
            return AuthPayload(
                token="", # No token for admin-created users (they must login)
                user=UserType(
                    id=new_user.id, username=new_user.username, 
                    email=new_user.email, role=new_user.role,
                    created_at=new_user.created_at,
                    created_by=new_user.created_by
                ),
                message=f"User {username} created by admin {current_admin.username}."
            )

    @strawberry.mutation(
        description="Upload a document for OCR processing. ",
        permission_classes=[IsAuthenticated]
    )
    async def upload_document(
        self,
        info: Info,
        file: Upload,
    ) -> UploadResponse:
        batch_id = str(uuid.uuid4()) # treat single upload as a batch of 1
        content: bytes = await file.read()
        filename: str = file.filename or "upload"
        content_type: str = file.content_type or "application/octet-stream"

        doc_id = str(uuid.uuid4())
        object_key = f"{doc_id}/{filename}"

        upload_file(object_key=object_key, data=content, content_type=content_type)

        current_user = info.context.user
        document = Document(
            id=doc_id,
            filename=filename,
            object_key=object_key,
            content_type=content_type,
            status=DocumentStatus.PENDING,
            batch_id=batch_id,
            user_id=current_user.id if current_user else None
        )
        async with AsyncSessionFactory() as session:
            session.add(document)
            await session.commit()

        await set_status(doc_id, DocumentStatus.PENDING.value)
        await publish_ocr_job(document_id=doc_id, object_key=object_key)

        return UploadResponse(
            id=doc_id,
            filename=filename,
            status=StatusEnum.PENDING,
            message="Document uploaded for OCR.",
            batch_id=batch_id
        )

    @strawberry.mutation(
        description="Upload multiple documents for batch processing.",
        permission_classes=[IsAuthenticated]
    )
    async def upload_documents(
        self,
        info: Info,
        files: list[Upload],
    ) -> list[UploadResponse]:
        batch_id = str(uuid.uuid4())
        responses = []
        
        for file in files:
            content: bytes = await file.read()
            filename: str = file.filename or "upload"
            content_type: str = file.content_type or "application/octet-stream"
            
            doc_id = str(uuid.uuid4())
            object_key = f"{doc_id}/{filename}"
            
            # Upload to MinIO
            upload_file(object_key=object_key, data=content, content_type=content_type)
            
            # DB entry
            current_user = info.context.user
            document = Document(
                id=doc_id,
                filename=filename,
                object_key=object_key,
                content_type=content_type,
                status=DocumentStatus.PENDING,
                batch_id=batch_id,
                user_id=current_user.id if current_user else None
            )
            
            async with AsyncSessionFactory() as session:
                session.add(document)
                await session.commit()
            
            # Redis & RabbitMQ
            try:
                await set_status(doc_id, DocumentStatus.PENDING.value)
                await publish_ocr_job(document_id=doc_id, object_key=object_key)
            except Exception as exc:
                logger.warning("Async task dispatch failed for %s: %s", doc_id, exc)
                
            responses.append(UploadResponse(
                id=doc_id,
                filename=filename,
                status=StatusEnum.PENDING,
                message="File added to batch.",
                batch_id=batch_id
            ))
            
        return responses

    @strawberry.mutation(
        description="Delete a document and its data (Admin Only).",
        permission_classes=[IsAdmin]
    )
    async def delete_document(self, id: str) -> bool:
        async with AsyncSessionFactory() as session:
            # We use a query to ensure we get the latest state
            doc = await session.get(Document, id)
            if not doc:
                logger.warning("Attempted to delete non-existent document: %s", id)
                return False
            
            # 1. Clean up MinIO storage first (External state)
            if doc.object_key:
                try:
                    delete_file(doc.object_key)
                except Exception as e:
                    logger.error("Failed to delete MinIO object %s: %s", doc.object_key, e)
            
            # 2. Delete from DB (Internal state)
            # Handle the difference between _FakeAsyncSession (shim) and true AsyncSession
            delete_res = session.delete(doc)
            if hasattr(delete_res, "__await__") or asyncio.iscoroutine(delete_res):
                await delete_res

            await session.commit()
            logger.info("Document %s permanently deleted.", id)
            return True

    @strawberry.mutation(
        description="Update corrected OCR text and metadata.",
        permission_classes=[IsAuthenticated]
    )
    async def update_document_text(
        self,
        id: str,
        extracted_text: Optional[str] = None,
        ocr_metadata: Optional[strawberry.scalars.JSON] = None,
    ) -> bool:
        async with AsyncSessionFactory() as session:
            doc = await session.get(Document, id)
            if not doc:
                return False
            
            if extracted_text is not None:
                doc.extracted_text = extracted_text
            if ocr_metadata is not None:
                doc.ocr_metadata = ocr_metadata
            
            await session.commit()
            logger.info("Updated corrected OCR data for document %s", id)
            return True

    @strawberry.mutation(
        description="Update structured document data (Patient, medicines, etc.).",
        permission_classes=[IsAuthenticated]
    )
    async def update_document_structured_data(
        self,
        id: str,
        structured_data: strawberry.scalars.JSON,
    ) -> bool:
        async with AsyncSessionFactory() as session:
            doc = await session.get(Document, id)
            if not doc:
                return False
            
            doc.structured_data = structured_data
            await session.commit()
            logger.info("Updated structured data for document %s", id)
            return True

    @strawberry.mutation(
        description="Re-run AI structured extraction on existing OCR text.",
        permission_classes=[IsAuthenticated]
    )
    async def reanalyze_document(self, id: str) -> Optional[strawberry.scalars.JSON]:
        async with AsyncSessionFactory() as session:
            doc = await session.get(Document, id)
            if not doc or not doc.extracted_text:
                logger.warning("Re-analysis failed: Document %s has no OCR text.", id)
                return None
            
            try:
                from app.services.parser_service import get_parser_service
                parser = get_parser_service()
                
                logger.info("Manually re-triggering AI extraction for document %s", id)
                structured = await parser.extract_structured_data(doc.extracted_text)
                
                # Update DB
                doc.structured_data = structured.model_dump()
                await session.commit()
                
                return doc.structured_data
            except Exception as e:
                logger.error("Re-analysis failed for %s: %s", id, e)
                return None
