"""
app/services/analytics_service.py
─────────────────────────────────
Orchestrates analytics data aggregation with Redis caching.
"""
import json
import logging
from datetime import datetime, timedelta
from typing import Dict, Any

from sqlalchemy import select, func, text, desc
from app.models.document import Document, DocumentStatus
from app.services.db_service import AsyncSessionFactory
from app.services.redis_service import get_redis

logger = logging.getLogger(__name__)

CACHE_KEY = "analytics:summary"
CACHE_TTL = 300  # 5 minutes

async def get_analytics_summary() -> Dict[str, Any]:
    """
    Returns an aggregated summary of document processing stats.
    Results are cached in Redis to minimize DB load.
    """
    redis = await get_redis()
    cached = await redis.get(CACHE_KEY)
    if cached:
        logger.debug("Returning cached analytics summary.")
        return json.loads(cached)

    logger.info("Computing fresh analytics summary from DB...")
    
    async with AsyncSessionFactory() as session:
        # 1. Total Documents & Status Distribution
        status_stmt = select(Document.status, func.count(Document.id)).group_by(Document.status)
        status_res = await session.execute(status_stmt)
        status_dist = [{"status": s.value, "count": c} for s, c in status_res.all()]
        total_docs = sum(s["count"] for s in status_dist)

        # 2. Average Processing Time (Seconds)
        # Only for terminal states: DONE or FAILED
        time_stmt = select(
            func.avg(
                func.extract('epoch', Document.updated_at) - func.extract('epoch', Document.created_at)
            )
        ).where(Document.status.in_([DocumentStatus.DONE, DocumentStatus.FAILED]))
        time_res = await session.execute(time_stmt)
        avg_time = time_res.scalar() or 0.0

        # 3. Top Medicines (JSONB Aggregation)
        # We use a raw SQL fragment for jsonb_array_elements
        med_stmt = text("""
            SELECT m->>'name' as med_name, count(*) as cnt
            FROM documents, jsonb_array_elements(CAST(structured_data AS JSONB)->'medicines') m
            WHERE structured_data->'medicines' IS NOT NULL
            GROUP BY med_name
            ORDER BY cnt DESC
            LIMIT 5
        """)
        med_res = await session.execute(med_stmt)
        top_meds = [{"name": row[0], "count": row[1]} for row in med_res.all()]

        # 4. Top Products (Manufacturing)
        prod_stmt = select(
            Document.structured_data.op('->>')('product_name').label('pname'),
            func.count(Document.id).label('cnt')
        ).where(Document.structured_data.op('->>')('product_name').is_not(None))\
         .group_by(text('pname')).order_by(desc('cnt')).limit(5)
        prod_res = await session.execute(prod_stmt)
        top_prods = [{"name": row[0], "count": row[1]} for row in prod_res.all()]

        # 5. Daily Daily Trends (Last 7 Days)
        seven_days_ago = datetime.now() - timedelta(days=7)
        trend_stmt = select(
            func.date_trunc('day', Document.created_at).label('day'),
            func.count(Document.id).label('cnt')
        ).where(Document.created_at >= seven_days_ago)\
         .group_by(text('day')).order_by('day')
        trend_res = await session.execute(trend_stmt)
        daily_trends = [{"date": row[0].strftime("%Y-%m-%d"), "count": row[1]} for row in trend_res.all()]

        summary = {
            "total_documents": total_docs,
            "status_distribution": status_dist,
            "avg_processing_time": float(avg_time),
            "top_medicines": top_meds,
            "top_products": top_prods,
            "daily_trends": daily_trends
        }

        # Cache the result
        await redis.set(CACHE_KEY, json.dumps(summary), ex=CACHE_TTL)
        return summary
