// services/documentService.ts
// Dual-endpoint pattern:
//   - Hasura client: CRUD reads, subscriptions (auto-generated)
//   - FastAPI client: file uploads, auth (custom logic)
import { hasuraClient } from './hasuraClient';
import { gqlClient } from './graphqlClient';
import { Document } from '@/types';
import { gql } from 'graphql-request';

// ── Hasura Queries (auto-generated from PostgreSQL schema) ──────────────────

const HASURA_GET_DOCUMENT = gql`
  query GetDocument($id: String!) {
    documents_by_pk(id: $id) {
      id
      filename
      object_key
      content_type
      status
      extracted_text
      summary
      ocr_metadata
      structured_data
      user_id
      batch_id
      error_message
      created_at
      updated_at
    }
  }
`;

const HASURA_LIST_DOCUMENTS = gql`
  query ListDocuments($limit: Int!, $offset: Int!) {
    documents(order_by: { created_at: desc }, limit: $limit, offset: $offset) {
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

const HASURA_SEARCH_DOCUMENTS = gql`
  query SearchDocuments($search: String!, $limit: Int!, $offset: Int!) {
    documents(
      where: {
        _or: [
          { filename: { _ilike: $search } }
          { extracted_text: { _ilike: $search } }
        ]
      }
      order_by: { created_at: desc }
      limit: $limit
      offset: $offset
    ) {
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

const HASURA_GET_BATCH_STATUS = gql`
  query GetBatchStatus($batchId: String!) {
    documents(where: { batch_id: { _eq: $batchId } }, order_by: { created_at: asc }) {
      id
      filename
      status
      created_at
      updated_at
    }
  }
`;

const HASURA_UPDATE_DOCUMENT_TEXT = gql`
  mutation UpdateDocumentText($id: String!, $extractedText: String, $ocrMetadata: jsonb) {
    update_documents_by_pk(
      pk_columns: { id: $id }
      _set: { extracted_text: $extractedText, ocr_metadata: $ocrMetadata }
    ) {
      id
    }
  }
`;

const HASURA_UPDATE_STRUCTURED_DATA = gql`
  mutation UpdateStructuredData($id: String!, $structuredData: jsonb!) {
    update_documents_by_pk(
      pk_columns: { id: $id }
      _set: { structured_data: $structuredData }
    ) {
      id
    }
  }
`;

const FASTAPI_DELETE_DOCUMENT = gql`
  mutation DeleteDocument($id: String!) {
    deleteDocument(id: $id)
  }
`;

// ── FastAPI Queries (kept for complex operations) ───────────────────────────

const FASTAPI_GET_DOCUMENT = gql`
  query GetDocument($documentId: String!) {
    getDocument(documentId: $documentId) {
      id filename objectKey contentType status
      extractedText ocrMetadata structuredData summary
      presignedUrl errorMessage createdAt updatedAt
    }
  }
`;

// ── Utility: Map Hasura snake_case to frontend camelCase ────────────────────

function mapHasuraDoc(doc: any): Document {
    if (!doc) return doc;
    return {
        id: doc.id,
        filename: doc.filename,
        objectKey: doc.object_key,
        contentType: doc.content_type,
        status: doc.status,
        extractedText: doc.extracted_text,
        summary: doc.summary,
        ocrMetadata: doc.ocr_metadata,
        structuredData: doc.structured_data,
        errorMessage: doc.error_message,
        presignedUrl: doc.presigned_url || null,
        createdAt: doc.created_at,
        updatedAt: doc.updated_at,
        relevanceScore: 0,
    } as Document;
}

// ── Exported Service Functions ──────────────────────────────────────────────

/**
 * Get a single document by ID.
 * Uses FastAPI for presignedUrl generation (MinIO-dependent).
 */
export async function getDocument(id: string): Promise<Document | null> {
    try {
        // Use FastAPI client — it generates presigned URLs
        const data = await gqlClient.request<{ getDocument: Document | null }>(
            FASTAPI_GET_DOCUMENT,
            { documentId: id }
        );
        return data.getDocument;
    } catch {
        // Fallback to Hasura if FastAPI is unavailable
        const data = await hasuraClient.request<{ documents_by_pk: any }>(
            HASURA_GET_DOCUMENT,
            { id }
        );
        return mapHasuraDoc(data.documents_by_pk);
    }
}

/**
 * List documents (paginated).
 * Uses Hasura for fast, auto-generated queries.
 */
export async function listDocuments(
    limit = 50,
    offset = 0
): Promise<Document[]> {
    try {
        const data = await hasuraClient.request<{ documents: any[] }>(
            HASURA_LIST_DOCUMENTS,
            { limit, offset }
        );
        return (data.documents || []).map(mapHasuraDoc);
    } catch {
        // Fallback to FastAPI
        const LIST_DOCS = gql`
            query ListDocuments($limit: Int, $offset: Int) {
                listDocuments(limit: $limit, offset: $offset) {
                    id filename contentType status createdAt updatedAt
                }
            }
        `;
        const data = await gqlClient.request<{ listDocuments: Document[] }>(LIST_DOCS, { limit, offset });
        return data.listDocuments;
    }
}

/**
 * Search documents by filename or extracted text.
 */
export async function searchDocuments(
    query: string,
    limit = 50,
    offset = 0
): Promise<Document[]> {
    const search = `%${query}%`;
    try {
        const data = await hasuraClient.request<{ documents: any[] }>(
            HASURA_SEARCH_DOCUMENTS,
            { search, limit, offset }
        );
        return (data.documents || []).map(mapHasuraDoc);
    } catch {
        // Fallback to FastAPI
        const SEARCH = gql`
            query SearchDocuments($query: String!, $limit: Int, $offset: Int) {
                searchDocuments(query: $query, limit: $limit, offset: $offset) {
                    id filename contentType status relevanceScore createdAt updatedAt
                }
            }
        `;
        const data = await gqlClient.request<{ searchDocuments: Document[] }>(SEARCH, { query, limit, offset });
        return data.searchDocuments;
    }
}

/**
 * Get batch status via Hasura.
 */
export async function getBatchStatus(batchId: string): Promise<Document[]> {
    const data = await hasuraClient.request<{ documents: any[] }>(
        HASURA_GET_BATCH_STATUS,
        { batchId }
    );
    return (data.documents || []).map(mapHasuraDoc);
}

/**
 * Update document text — via Hasura mutation.
 */
export async function updateDocumentText(
    id: string,
    extractedText?: string,
    ocrMetadata?: any
): Promise<boolean> {
    try {
        await hasuraClient.request(HASURA_UPDATE_DOCUMENT_TEXT, {
            id,
            extractedText,
            ocrMetadata,
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Update structured document data — via Hasura mutation.
 */
export async function updateDocumentStructuredData(
    id: string,
    structuredData: any
): Promise<boolean> {
    try {
        await hasuraClient.request(HASURA_UPDATE_STRUCTURED_DATA, {
            id,
            structuredData,
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Delete a document — via FastAPI mutation (handles cleanup).
 */
export async function deleteDocument(id: string): Promise<boolean> {
    try {
        const data = await gqlClient.request<{ deleteDocument: boolean }>(
            FASTAPI_DELETE_DOCUMENT,
            { id }
        );
        return data.deleteDocument;
    } catch (err) {
        console.error("Delete failed:", err);
        return false;
    }
}
/**
 * Re-run AI analysis on an existing document.
 */
export async function reanalyzeDocument(id: string): Promise<Document | null> {
    const REANALYZE_MUTATION = gql`
        mutation ReanalyzeDocument($id: String!) {
            reanalyzeDocument(id: $id)
        }
    `;
    try {
        const data = await gqlClient.request<{ reanalyzeDocument: any }>(
            REANALYZE_MUTATION,
            { id }
        );
        if (data.reanalyzeDocument) {
            // Re-fetch the full document to sync all fields
            return await getDocument(id);
        }
        return null;
    } catch (err) {
        console.error("Re-analysis failed:", err);
        return null;
    }
}
