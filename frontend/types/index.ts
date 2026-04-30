// types/index.ts — Shared TypeScript types

export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';

export interface Document {
  id: string;
  filename: string;
  objectKey: string;
  contentType: string | null;
  status: DocumentStatus;
  extractedText: string | null;
  summary: string | null;
  ocrMetadata: any | null;
  structuredData: any | null;
  relevanceScore?: number;
  presignedUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadResponse {
  id: string;
  filename: string;
  status: DocumentStatus;
  message: string;
}

export interface DocumentsState {
  items: Document[];
  loading: boolean;
  error: string | null;
}

export interface UploadState {
  uploading: boolean;
  progress: number;
  error: string | null;
  uploadedId: string | null;
}

export interface WebSocketMessage {
  document_id: string;
  status: DocumentStatus;
  message?: string;
}

export interface User {
  id: string;
  username: string;
  role: 'admin' | 'user';
}

export interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
}
