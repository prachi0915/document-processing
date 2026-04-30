"""
app/services/websocket_manager.py
─────────────────────────────────
Manager for tracking and broadcasting to active WebSocket connections.
"""
import logging
import json
from typing import Dict, Set
from fastapi import WebSocket

logger = logging.getLogger(__name__)

class ConnectionManager:
    """Manages WebSocket connections grouped by document_id."""

    def __init__(self):
        # Mapping: document_id -> set of active WebSockets
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, document_id: str):
        """Accept connection and register under a document_id."""
        await websocket.accept()
        if document_id not in self.active_connections:
            self.active_connections[document_id] = set()
        self.active_connections[document_id].add(websocket)
        logger.info("WebSocket connected: doc_id=%s. Total connections for doc: %d", 
                    document_id, len(self.active_connections[document_id]))

    def disconnect(self, websocket: WebSocket, document_id: str):
        """Unregister a disconnected WebSocket."""
        if document_id in self.active_connections:
            self.active_connections[document_id].discard(websocket)
            if not self.active_connections[document_id]:
                del self.active_connections[document_id]
        logger.info("WebSocket disconnected: doc_id=%s", document_id)

    async def send_personal_message(self, message: str, websocket: WebSocket):
        """Send a message to a single client."""
        await websocket.send_text(message)

    async def broadcast_to_document(self, document_id: str, message: str):
        """Broadcast a message to all clients interested in a document_id."""
        if document_id in self.active_connections:
            # Create a copy to avoid "Set changed size during iteration" errors
            for connection in list(self.active_connections[document_id]):
                try:
                    await connection.send_text(message)
                except Exception as e:
                    logger.warning("Failed to send WS message to a client: %s", e)
                    # Optional: handle stale connections here

# Global singleton manager
manager = ConnectionManager()
