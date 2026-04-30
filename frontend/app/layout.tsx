// app/layout.tsx — Root layout
import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';
import { Navbar } from '@/components/layout/Navbar';

export const metadata: Metadata = {
    title: 'DocAI — AI Document Processing Platform',
    description: 'Upload documents for OCR processing, view extracted text, and annotate results in real-time.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body className="min-h-screen text-slate-900 bg-slate-50 dark:text-slate-100 dark:bg-slate-950 dark:bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 transition-colors duration-200">
                <Providers>
                    <Navbar />
                    <main className="pt-16 min-h-screen">
                        {children}
                    </main>
                </Providers>
            </body>
        </html>
    );
}
