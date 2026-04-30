// services/graphqlClient.ts
import { GraphQLClient } from 'graphql-request';

const GRAPHQL_ENDPOINT =
    process.env.NEXT_PUBLIC_GRAPHQL_URL || 'http://localhost:8000/graphql';

export const gqlClient = new GraphQLClient(GRAPHQL_ENDPOINT, {
    headers: () => {
        if (typeof window === 'undefined') return {};
        const token = localStorage.getItem('docai_token');
        return token ? { Authorization: `Bearer ${token}` } : {};
    },
});
