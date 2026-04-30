// store/slices/authSlice.ts
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { AuthState, User } from '@/types';
import { gqlClient } from '@/services/graphqlClient';
import { gql } from 'graphql-request';

const LOGIN_MUTATION = gql`
  mutation Login($username: String!, $password: String!) {
    login(username: $username, password: $password) {
      token
      user { id username role }
      message
    }
  }
`;

const initialState: AuthState = {
    user: null,
    token: typeof window !== 'undefined' ? localStorage.getItem('docai_token') : null,
    loading: false,
    error: null,
};

export const login = createAsyncThunk(
    'auth/login',
    async ({ username, password }: any, { rejectWithValue }) => {
        try {
            const data: any = await gqlClient.request(LOGIN_MUTATION, { username, password });
            const { token, user } = data.login;
            localStorage.setItem('docai_token', token);
            localStorage.setItem('docai_user', JSON.stringify(user));
            return { token, user };
        } catch (err: any) {
            return rejectWithValue(err.response?.errors?.[0]?.message || 'Login failed');
        }
    }
);

const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        logout(state) {
            state.user = null;
            state.token = null;
            localStorage.removeItem('docai_token');
            localStorage.removeItem('docai_user');
        },
        hydrateAuth(state) {
            const userStr = localStorage.getItem('docai_user');
            if (userStr) {
                state.user = JSON.parse(userStr);
            }
        }
    },
    extraReducers: (builder) => {
        builder
            .addCase(login.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(login.fulfilled, (state, action: PayloadAction<{ token: string; user: User }>) => {
                state.loading = false;
                state.token = action.payload.token;
                state.user = action.payload.user;
            })
            .addCase(login.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload as string;
            });
    },
});

export const { logout, hydrateAuth } = authSlice.actions;
export default authSlice.reducer;
