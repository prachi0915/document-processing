// services/uploadService.ts
// Handles multipart form uploads for the GraphQL uploadDocument mutation.
// graphql-request does not support multipart by default, so we use the
// GraphQL multipart request spec manually via the Fetch API.

import { UploadResponse } from '@/types';

const GRAPHQL_ENDPOINT =
    process.env.NEXT_PUBLIC_GRAPHQL_URL || 'http://localhost:8000/graphql';

const UPLOAD_BATCH_MUTATION = `
  mutation UploadDocuments($files: [Upload!]!) {
    uploadDocuments(files: $files) {
      id filename status message batchId
    }
  }
`;

const UPLOAD_MUTATION = `
  mutation UploadDocument($file: Upload!) {
    uploadDocument(file: $file) {
      id filename status message batchId
    }
  }
`;

export async function uploadDocument(file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append('operations', JSON.stringify({
        query: UPLOAD_MUTATION,
        variables: { file: null },
    }));
    formData.append('map', JSON.stringify({ '0': ['variables.file'] }));
    formData.append('0', file, file.name);

    const token = typeof window !== 'undefined' ? localStorage.getItem('docai_token') : null;
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

    const response = await fetch(GRAPHQL_ENDPOINT, { method: 'POST', headers, body: formData });
    if (!response.ok) throw new Error(`Upload failed: HTTP ${response.status}`);
    const json = await response.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);
    return json.data.uploadDocument as UploadResponse;
}

export async function uploadDocuments(files: File[]): Promise<UploadResponse[]> {
    const formData = new FormData();
    
    const variables = { files: files.map(() => null) };
    formData.append('operations', JSON.stringify({
        query: UPLOAD_BATCH_MUTATION,
        variables,
    }));

    const map: Record<string, string[]> = {};
    files.forEach((_, i) => {
        map[i.toString()] = [`variables.files.${i}`];
    });
    formData.append('map', JSON.stringify(map));

    files.forEach((file, i) => {
        formData.append(i.toString(), file, file.name);
    });

    const token = typeof window !== 'undefined' ? localStorage.getItem('docai_token') : null;
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

    const response = await fetch(GRAPHQL_ENDPOINT, { method: 'POST', headers, body: formData });
    if (!response.ok) throw new Error(`Batch upload failed: HTTP ${response.status}`);
    const json = await response.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);
    
    return json.data.uploadDocuments as UploadResponse[];
}
