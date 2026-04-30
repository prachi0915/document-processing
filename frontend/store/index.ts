// store/index.ts
import { configureStore } from '@reduxjs/toolkit';
import documentsReducer from './slices/documentsSlice';
import uploadReducer from './slices/uploadSlice';
import authReducer from './slices/authSlice';

export const store = configureStore({
    reducer: {
        documents: documentsReducer,
        upload: uploadReducer,
        auth: authReducer,
    },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
