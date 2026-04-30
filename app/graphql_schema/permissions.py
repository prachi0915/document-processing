"""
app/graphql_schema/permissions.py
─────────────────────────────────
Strawberry permission classes for RBAC.
"""
from typing import Any
from strawberry.permission import BasePermission
from strawberry.types import Info
from app.models.user import UserRole

class IsAuthenticated(BasePermission):
    message = "Authentication required to access this resource."

    async def has_permission(self, source: Any, info: Info, **kwargs) -> bool:
        return info.context.user is not None

class IsAdmin(BasePermission):
    message = "Administrator privileges required."

    async def has_permission(self, source: Any, info: Info, **kwargs) -> bool:
        user = info.context.user
        return user is not None and user.role == UserRole.ADMIN
