'use client';
// components/dashboard/DocumentCard.tsx
import Link from 'next/link';
import { Document } from '@/types';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Trash2, Eye } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { deleteDocumentThunk } from '@/store/slices/documentsSlice';

function formatDate(iso: string) {
    return new Date(iso).toLocaleString('en-US', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
}

function FileIcon({ contentType }: { contentType: string | null }) {
    const isPDF = contentType?.includes('pdf');
    return (
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-xs font-bold ${isPDF ? 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300'
            }`}>
            {isPDF ? 'PDF' : 'IMG'}
        </div>
    );
}

export function DocumentCard({ doc }: { doc: Document }) {
    const dispatch = useAppDispatch();
    const user = useAppSelector(s => s.auth.user);
    const isAdmin = user?.role === 'admin';

    const handleDelete = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.confirm(`Are you sure you want to permanently delete "${doc.filename}"? This cannot be undone.`)) {
            dispatch(deleteDocumentThunk(doc.id));
        }
    };

    return (
        <div className="relative group">
            <Link href={`/review/${doc.id}`} className="block">
                <Card hover className={`flex items-center gap-4 border-2 ${doc.relevanceScore && doc.relevanceScore > 0.05 ? 'border-violet-300 bg-violet-50 dark:border-violet-500/20 dark:bg-violet-500/5' : 'border-transparent dark:border-white/5'}`}>
                    <FileIcon contentType={doc.contentType} />
                    <div className="flex-1 min-w-0 pr-32">
                        <div className="flex items-center gap-2">
                             <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{doc.filename}</p>
                             {doc.relevanceScore && doc.relevanceScore > 0.05 && (
                                <span className="text-[9px] bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-400 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-wider">
                                    Top Match
                                </span>
                             )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{formatDate(doc.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <StatusBadge status={doc.status} size="sm" />
                    </div>
                </Card>
            </Link>
            
            <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10 opacity-0 group-hover:opacity-100 transition-all flex items-center gap-2">
                {isAdmin && (
                    <button 
                        onClick={handleDelete}
                        className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200 transition-colors"
                        title="Delete Document"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                )}
                <Link href={`/review/${doc.id}`}>
                    <button className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-lg shadow-lg shadow-violet-600/20 transition-all active:scale-95 group/btn">
                        <Eye className="w-3.5 h-3.5 group-hover/btn:scale-110 transition-transform" />
                        Review
                    </button>
                </Link>
            </div>
        </div>
    );
}
