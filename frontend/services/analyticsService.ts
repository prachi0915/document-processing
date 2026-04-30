// services/analyticsService.ts
import { gqlClient } from './graphqlClient';
import { gql } from 'graphql-request';

const GET_ANALYTICS = gql`
  query GetAnalytics {
    getAnalytics {
      totalDocuments
      statusDistribution {
        status
        count
      }
      avgProcessingTime
      topMedicines {
        name
        count
      }
      topProducts {
        name
        count
      }
      dailyTrends {
        date
        count
      }
    }
  }
`;

export interface AnalyticsSummary {
    totalDocuments: number;
    statusDistribution: Array<{ status: string; count: number }>;
    avgProcessingTime: number;
    topMedicines: Array<{ name: string; count: number }>;
    topProducts: Array<{ name: string; count: number }>;
    dailyTrends: Array<{ date: string; count: number }>;
}

export async function fetchAnalytics(): Promise<AnalyticsSummary> {
    const data = await gqlClient.request<{ getAnalytics: AnalyticsSummary }>(GET_ANALYTICS);
    return data.getAnalytics;
}
