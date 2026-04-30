"""
app/routes/websocket_route.py
─────────────────────────────
WebSocket endpoint for real-time document processing updates.
"""
import logging
import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.websocket_manager import manager
from app.services.redis_service import subscribe_to_status, get_status

router = APIRouter(prefix="/ws", tags=["WebSockets"])
logger = logging.getLogger(__name__)

@router.websocket("/status/{document_id}")
async def websocket_status_endpoint(websocket: WebSocket, document_id: str):
    """
    WebSocket endpoint that streams real-time status updates for a document.
    """
    await manager.connect(websocket, document_id)
    
    # ── Step 1: Send current state immediately ────────────────────────────
    current_status = await get_status(document_id)
    if current_status:
        await websocket.send_json({
            "document_id": document_id,
            "status": current_status,
            "event": "current_state",
            "message": f"Initial status: {current_status}"
        })

    # ── Step 2: Listen to Redis Pub/Sub in a background task ───────────────
    stop_event = asyncio.Event()

    async def redis_listener():
        try:
            async for message in subscribe_to_status(document_id):
                if stop_event.is_set():
                    break
                # Forward Redis message (already JSON string) to WebSocket
                await websocket.send_text(message)
        except Exception as e:
            logger.error("Error in Redis listener for doc %s: %s", document_id, e)

    listener_task = asyncio.create_task(redis_listener())

    try:
        # Keep the connection open and wait for disconnect
        while True:
            # We can also receive messages from the client if needed
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected gracefully: %s", document_id)
    except Exception as e:
        logger.error("WebSocket error for doc %s: %s", document_id, e)
    finally:
        manager.disconnect(websocket, document_id)
        stop_event.set()
        listener_task.cancel()
        try:
            await websocket.close()
        except:
            pass
