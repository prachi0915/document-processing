// services/hasuraSubscriptions.ts
// Real-time GraphQL subscriptions via Hasura WebSocket
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { HASURA_WS_URL } from './hasuraClient';

interface SubscriptionOptions {
    query: string;
    variables?: Record<string, any>;
    onData?: (data: any) => void;
    onError?: (error: any) => void;
}

/**
 * Hook for subscribing to Hasura GraphQL subscriptions via WebSocket.
 * Uses the graphql-ws protocol that Hasura supports.
 */
export function useHasuraSubscription<T = any>({ query, variables, onData, onError }: SubscriptionOptions) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<any>(null);
    const wsRef = useRef<WebSocket | null>(null);

    const connect = useCallback(() => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('docai_token') : null;

        const ws = new WebSocket(HASURA_WS_URL, 'graphql-ws');
        wsRef.current = ws;

        ws.onopen = () => {
            // Send connection init with auth
            ws.send(JSON.stringify({
                type: 'connection_init',
                payload: {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                },
            }));
        };

        ws.onmessage = (event) => {
            const message = JSON.parse(event.data);

            switch (message.type) {
                case 'connection_ack':
                    // Connection established — start subscription
                    ws.send(JSON.stringify({
                        id: '1',
                        type: 'start',
                        payload: { query, variables },
                    }));
                    break;

                case 'data':
                    setLoading(false);
                    const result = message.payload?.data;
                    setData(result);
                    onData?.(result);
                    break;

                case 'error':
                    setLoading(false);
                    setError(message.payload);
                    onError?.(message.payload);
                    break;

                case 'complete':
                    break;
            }
        };

        ws.onerror = (err) => {
            setError(err);
            onError?.(err);
        };

        ws.onclose = () => {
            // Auto-reconnect after 3 seconds
            setTimeout(() => {
                if (wsRef.current === ws) {
                    connect();
                }
            }, 3000);
        };
    }, [query, variables, onData, onError]);

    useEffect(() => {
        connect();
        return () => {
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
        };
    }, [connect]);

    return { data, loading, error };
}

/**
 * Subscribe to real-time document status changes.
 * Uses Hasura's auto-generated subscription on the documents table.
 */
export function useDocumentSubscription(documentId: string | null) {
    const query = `
        subscription DocumentStatus($id: String!) {
            documents_by_pk(id: $id) {
                id
                filename
                status
                extracted_text
                summary
                structured_data
                error_message
                updated_at
            }
        }
    `;

    return useHasuraSubscription({
        query,
        variables: documentId ? { id: documentId } : undefined,
    });
}

/**
 * Subscribe to all documents list (real-time dashboard).
 */
export function useDocumentsListSubscription(limit: number = 20) {
    const query = `
        subscription DocumentsList($limit: Int!) {
            documents(order_by: { created_at: desc }, limit: $limit) {
                id
                filename
                content_type
                status
                summary
                created_at
                updated_at
            }
        }
    `;

    return useHasuraSubscription({
        query,
        variables: { limit },
    });
}
