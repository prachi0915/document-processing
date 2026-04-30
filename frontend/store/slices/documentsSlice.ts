// store/slices/documentsSlice.ts
import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Document, DocumentStatus, DocumentsState } from '@/types';
import { listDocuments, getDocument, searchDocuments, deleteDocument } from '@/services/documentService';

const initialState: DocumentsState = {
    items: [],
    loading: false,
    error: null,
};

export const fetchDocuments = createAsyncThunk(
    'documents/fetchAll',
    async (_, { rejectWithValue }) => {
        try {
            return await listDocuments(50, 0);
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

export const searchDocumentsThunk = createAsyncThunk(
    'documents/search',
    async (query: string, { rejectWithValue }) => {
        try {
            return await searchDocuments(query);
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

export const fetchDocument = createAsyncThunk(
    'documents/fetchOne',
    async (id: string, { rejectWithValue }) => {
        try {
            const doc = await getDocument(id);
            if (!doc) throw new Error('Document not found');
            return doc;
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

export const deleteDocumentThunk = createAsyncThunk(
    'documents/delete',
    async (id: string, { rejectWithValue }) => {
        try {
            const success = await deleteDocument(id);
            if (!success) throw new Error('Delete failed');
            return id;
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

const documentsSlice = createSlice({
    name: 'documents',
    initialState,
    reducers: {
        updateDocumentStatus(
            state,
            action: PayloadAction<{ id: string; status: DocumentStatus }>
        ) {
            const doc = state.items.find((d) => d.id === action.payload.id);
            if (doc) doc.status = action.payload.status;
        },
        upsertDocument(state, action: PayloadAction<Document>) {
            const idx = state.items.findIndex((d) => d.id === action.payload.id);
            if (idx >= 0) state.items[idx] = action.payload;
            else state.items.unshift(action.payload);
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchDocuments.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchDocuments.fulfilled, (state, action) => {
                state.loading = false;
                state.items = action.payload;
            })
            .addCase(fetchDocuments.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload as string;
            })
            .addCase(searchDocumentsThunk.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(searchDocumentsThunk.fulfilled, (state, action) => {
                state.loading = false;
                state.items = action.payload;
            })
            .addCase(searchDocumentsThunk.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload as string;
            })
            .addCase(fetchDocument.fulfilled, (state, action) => {
                const idx = state.items.findIndex((d) => d.id === action.payload.id);
                if (idx >= 0) state.items[idx] = action.payload;
                else state.items.unshift(action.payload);
            })
            .addCase(deleteDocumentThunk.fulfilled, (state, action) => {
                state.items = state.items.filter(d => d.id !== action.payload);
            });
    },
});

export const { updateDocumentStatus, upsertDocument } = documentsSlice.actions;
export default documentsSlice.reducer;
