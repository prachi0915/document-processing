'use client';
// app/upload/page.tsx
import { useEffect } from 'react';
import { useAppDispatch } from '@/store/hooks';
import { resetUpload } from '@/store/slices/uploadSlice';
import { FileDropzone } from '@/components/upload/FileDropzone';

export default function UploadPage() {
    const dispatch = useAppDispatch();

    // Clear previous upload state when entering this page
    useEffect(() => {
        dispatch(resetUpload());
    }, [dispatch]);

    return (
        <div className="max-w-2xl mx-auto px-6 py-10">
            {/* Header */}
            <div className="mb-10 text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 mb-4 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-500/30">
                    <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                </div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Upload Document</h1>
                <p className="text-slate-600 dark:text-slate-400 text-sm mt-2">
                    Drag and drop or browse to upload a document for AI-powered OCR processing.
                </p>
            </div>

            {/* Dropzone */}
            <FileDropzone />

            {/* Info cards */}
            <div className="grid grid-cols-3 gap-4 mt-10">
                {[
                    { icon: '⚡', title: 'Fast Processing', desc: 'Async OCR via Tesseract' },
                    { icon: '🔴', title: 'Live Status', desc: 'Real-time WebSocket updates' },
                    { icon: '✏️', title: 'Annotations', desc: 'Fabric.js canvas overlay' },
                ].map(({ icon, title, desc }) => (
                    <div
                        key={title}
                        className="rounded-xl border border-slate-200 bg-white/50 dark:border-white/10 dark:bg-slate-800/50 p-4 text-center"
                    >
                        <p className="text-2xl mb-2">{icon}</p>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">{title}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-500 mt-0.5">{desc}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
