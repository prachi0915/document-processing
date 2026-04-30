'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { getBatchStatus } from '@/services/documentService';
import { Document } from '@/types';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { Button } from '@/components/ui/Button';

export default function BatchStatusPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: batchId } = use(params);
    const [docs, setDocs] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStatus = async () => {
            try {
                const results = await getBatchStatus(batchId);
                setDocs(results);
            } catch (err) {
                console.error("Failed to fetch batch status", err);
            } finally {
                setLoading(false);
            }
        };

        fetchStatus();
        const interval = setInterval(fetchStatus, 3000); // Poll every 3 seconds
        return () => clearInterval(interval);
    }, [batchId]);

    if (loading) return (
        <div className="flex items-center justify-center min-h-[60vh]">
            <Spinner size={12} />
        </div>
    );

    const completedCount = docs.filter(d => d.status === 'DONE').length;
    const failedCount = docs.filter(d => d.status === 'FAILED').length;
    const processingCount = docs.filter(d => d.status === 'PROCESSING' || d.status === 'PENDING').length;
    const progress = docs.length > 0 ? ((completedCount + failedCount) / docs.length) * 100 : 0;

    return (
        <div className="max-w-4xl mx-auto px-6 py-10 space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Batch Processing</h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-2">Batch ID: <span className="font-mono text-xs">{batchId}</span></p>
                </div>
                <div className="text-right">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{completedCount} / {docs.length} Completed</p>
                    <div className="w-48 h-2 bg-slate-200 dark:bg-white/10 rounded-full mt-2 overflow-hidden shadow-inner">
                        <div 
                            className="h-full bg-violet-600 dark:bg-violet-500 transition-all duration-500 ease-out shadow-[0_0_10px_rgba(124,58,237,0.3)]"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {docs.map((doc) => (
                    <Card key={doc.id} className="flex items-center justify-between p-4 group bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:shadow-lg transition-all">
                        <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-[10px] font-black tracking-tight ${
                                doc.status === 'DONE' ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 
                                doc.status === 'FAILED' ? 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400' : 
                                'bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-400 animate-pulse'
                            }`}>
                                {doc.filename.split('.').pop()?.toUpperCase() || 'DOC'}
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[300px]">{doc.filename}</h4>
                                <p className="text-[10px] text-slate-500 mt-0.5">ID: {doc.id}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-6">
                            <StatusBadge status={doc.status} />
                            {doc.status === 'DONE' && (
                                <Link href={`/review/${doc.id}`}>
                                    <Button size="sm" variant="secondary" className="opacity-0 group-hover:opacity-100 transition-opacity">
                                        View Result
                                    </Button>
                                </Link>
                            )}
                        </div>
                    </Card>
                ))}
            </div>

            {processingCount === 0 && (
                <div className="pt-6 border-t border-slate-200 dark:border-white/10 flex justify-center">
                    <Link href="/dashboard">
                        <Button size="lg" className="px-8 shadow-xl shadow-violet-500/20">
                            Back to Dashboard
                        </Button>
                    </Link>
                </div>
            )}
        </div>
    );
}
