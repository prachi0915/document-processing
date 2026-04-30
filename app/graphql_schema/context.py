"""
app/graphql_schema/context.py
─────────────────────────────
Extracts current user from request headers for Strawberry context.
"""
from typing import Optional
from strawberry.fastapi import BaseContext
from fastapi import Request

from app.services.auth_service import decode_access_token
from app.models.user import User
from app.services.db_service import AsyncSessionFactory

class Context(BaseContext):
    user: Optional[User] = None

    def __init__(self, request: Request, **kwargs):
        super().__init__(**kwargs)
        self.request = request
        self.user = None

async def get_context(request: Request) -> Context:
    context = Context(request=request)
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return context

    token = auth_header.split(" ")[1]
    payload = decode_access_token(token)
    if not payload:
        return context

    user_id = payload.get("sub")
    if not user_id:
        return context

    async with AsyncSessionFactory() as session:
        user = await session.get(User, user_id)
        if user and user.is_active:
            context.user = user

    return context
