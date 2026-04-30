'use client';

import { ReactNode, useEffect } from 'react';
import { Provider } from 'react-redux';
import { store } from '@/store';
import { hydrateAuth } from '@/store/slices/authSlice';
import { ThemeProvider } from 'next-themes';

export function Providers({ children }: { children: ReactNode }) {
    useEffect(() => {
        store.dispatch(hydrateAuth());
    }, []);

    return (
        <Provider store={store}>
            <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
                {children}
            </ThemeProvider>
        </Provider>
    );
}
