"""
app/models/base.py
──────────────────
SQLAlchemy declarative base used by all ORM models.
"""
from sqlalchemy.orm import DeclarativeBase, MappedColumn
from sqlalchemy import Column, DateTime, func
import uuid


class Base(DeclarativeBase):
    """Shared async-compatible declarative base."""
    pass
