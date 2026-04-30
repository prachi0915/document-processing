// services/hasuraClient.ts
// GraphQL client for Hasura Engine — used for auto-generated CRUD and subscriptions
import { GraphQLClient } from 'graphql-request';

const HASURA_ENDPOINT =
    process.env.NEXT_PUBLIC_HASURA_URL || 'http://localhost:8080/v1/graphql';

export const hasuraClient = new GraphQLClient(HASURA_ENDPOINT, {
    headers: () => {
        if (typeof window === 'undefined') return {};
        const token = localStorage.getItem('docai_token');
        return token ? { Authorization: `Bearer ${token}` } : {};
    },
});

export const HASURA_WS_URL =
    process.env.NEXT_PUBLIC_HASURA_WS_URL || 'ws://localhost:8080/v1/graphql';
