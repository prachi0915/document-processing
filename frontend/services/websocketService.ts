// services/websocketService.ts
// Custom React hook for subscribing to real-time document status via WebSocket.

'use client';
import { useEffect, useRef, useState } from 'react';
import { DocumentStatus, WebSocketMessage } from '@/types';

const WS_BASE =
    process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000';

type UseDocumentStatusOptions = {
    onStatusChange?: (status: DocumentStatus) => void;
};

export function useDocumentStatus(
    documentId: string | null,
    options?: UseDocumentStatusOptions
) {
    const [status, setStatus] = useState<DocumentStatus | null>(null);
    const [connected, setConnected] = useState(false);
    const wsRef = useRef<WebSocket | null>(null);

    useEffect(() => {
        if (!documentId) return;

        const ws = new WebSocket(`${WS_BASE}/ws/${documentId}`);
        wsRef.current = ws;

        ws.onopen = () => setConnected(true);

        ws.onmessage = (event) => {
            try {
                const msg: WebSocketMessage = JSON.parse(event.data);
                setStatus(msg.status);
                options?.onStatusChange?.(msg.status);
            } catch {
                // ignore malformed messages
            }
        };

        ws.onclose = () => setConnected(false);
        ws.onerror = () => setConnected(false);

        return () => {
            ws.close();
            wsRef.current = null;
        };
    }, [documentId]);

    return { status, connected };
}
