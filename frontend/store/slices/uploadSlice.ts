// store/slices/uploadSlice.ts
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { UploadState } from '@/types';
import { uploadDocument, uploadDocuments } from '@/services/uploadService';

const initialState: UploadState = {
    uploading: false,
    progress: 0,
    error: null,
    uploadedId: null,
};

export const uploadFile = createAsyncThunk(
    'upload/uploadFile',
    async (file: File, { rejectWithValue }) => {
        try {
            return await uploadDocument(file);
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

export const uploadFiles = createAsyncThunk(
    'upload/uploadFiles',
    async (files: File[], { rejectWithValue }) => {
        try {
            return await uploadDocuments(files);
        } catch (err: unknown) {
            return rejectWithValue((err as Error).message);
        }
    }
);

const uploadSlice = createSlice({
    name: 'upload',
    initialState,
    reducers: {
        resetUpload(state) {
            state.uploading = false;
            state.progress = 0;
            state.error = null;
            state.uploadedId = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(uploadFile.pending, (state) => {
                state.uploading = true;
                state.error = null;
                state.uploadedId = null;
                state.progress = 10;
            })
            .addCase(uploadFile.fulfilled, (state, action) => {
                state.uploading = false;
                state.progress = 100;
                state.uploadedId = action.payload.id;
            })
            .addCase(uploadFile.rejected, (state, action) => {
                state.loading = false;
                state.progress = 0;
                state.error = action.payload as string;
            })
            .addCase(uploadFiles.pending, (state) => {
                state.uploading = true;
                state.error = null;
                state.progress = 10;
            })
            .addCase(uploadFiles.fulfilled, (state) => {
                state.uploading = false;
                state.progress = 100;
            })
            .addCase(uploadFiles.rejected, (state, action) => {
                state.uploading = false;
                state.progress = 0;
                state.error = action.payload as string;
            });
    },
});

export const { resetUpload } = uploadSlice.actions;
export default uploadSlice.reducer;
