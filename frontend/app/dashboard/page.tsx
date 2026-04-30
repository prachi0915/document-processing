'use client';
// app/dashboard/page.tsx
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchDocuments, searchDocumentsThunk } from '@/store/slices/documentsSlice';
import { DocumentCard } from '@/components/dashboard/DocumentCard';
import { StatsRow } from '@/components/dashboard/StatsRow';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

export default function DashboardPage() {
    const dispatch = useAppDispatch();
    const { items, loading, error } = useAppSelector((s) => s.documents);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (searchTerm.trim()) {
            const timer = setTimeout(() => {
                dispatch(searchDocumentsThunk(searchTerm));
            }, 600);
            return () => clearTimeout(timer);
        } else {
            dispatch(fetchDocuments());
        }
    }, [dispatch, searchTerm]);

    return (
        <div className="max-w-4xl mx-auto px-6 py-10">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Documents</h1>
                    <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
                        {items.length} result{items.length !== 1 ? 's' : ''} found
                    </p>
                </div>
                
                <div className="flex items-center gap-4 flex-1 max-w-md">
                    <div className="relative flex-1">
                        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        <input 
                            type="text" 
                            placeholder="Search by name, medicine, or text..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-violet-500/50 transition-all shadow-sm dark:shadow-inner"
                        />
                    </div>
                    <Link href="/upload">
                        <Button size="md">
                            Upload
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Stats */}
            {items.length > 0 && <StatsRow documents={items} />}

            {/* Content */}
            {loading && (
                <div className="flex items-center justify-center py-24">
                    <Spinner size={10} />
                </div>
            )}

            {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-6 text-center">
                    <p className="text-red-700 dark:text-red-300 font-medium">Failed to load documents</p>
                    <p className="text-red-600/70 dark:text-red-400/70 text-sm mt-1">{error}</p>
                    <Button
                        variant="secondary"
                        size="sm"
                        className="mt-4"
                        onClick={() => dispatch(fetchDocuments())}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {!loading && !error && items.length === 0 && (
                <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                    <div className="w-20 h-20 rounded-2xl bg-violet-100 dark:bg-violet-500/10 flex items-center justify-center">
                        <svg className="w-10 h-10 text-violet-600/50 dark:text-violet-400/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                                d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0121 9.414V19a2 2 0 01-2 2z" />
                        </svg>
                    </div>
                    <div>
                        <p className="text-slate-900 dark:text-white font-medium">No documents yet</p>
                        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">Upload your first document to get started</p>
                    </div>
                    <Link href="/upload">
                        <Button>Upload Document</Button>
                    </Link>
                </div>
            )}

            {!loading && !error && items.length > 0 && (
                <div className="space-y-3">
                    {items.map((doc) => (
                        <DocumentCard key={doc.id} doc={doc} />
                    ))}
                </div>
            )}
        </div>
    );
}
