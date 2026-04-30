"""
scripts/create_admin.py
───────────────────────
One-time script to create the initial admin user.
"""
import asyncio
import sys
import os

# Add the project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.services.db_service import AsyncSessionFactory, create_all_tables
from app.models.user import User, UserRole
from app.services.auth_service import get_password_hash

async def create_admin():
    print("Initializing database tables...")
    await create_all_tables()
    
    async with AsyncSessionFactory() as session:
        username = "admin"
        password = "adminpassword"
        
        from sqlalchemy import select
        stmt = select(User).where(User.username == username)
        result = await session.execute(stmt)
        if result.scalar_one_or_none():
            print(f"User '{username}' already exists.")
            return

        print(f"Creating admin user: {username}...")
        admin = User(
            username=username,
            email="admin@example.com",
            hashed_password=get_password_hash(password),
            role=UserRole.ADMIN
        )
        session.add(admin)
        
        # Also create a standard user for testing
        user = User(
            username="user",
            email="user@example.com",
            hashed_password=get_password_hash("userpassword"),
            role=UserRole.USER
        )
        session.add(user)
        
        await session.commit()
        print("Success! Admin created (admin/adminpassword) and User created (user/userpassword).")

if __name__ == "__main__":
    asyncio.run(create_admin())
