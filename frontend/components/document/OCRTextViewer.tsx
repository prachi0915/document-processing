// components/document/OCRTextViewer.tsx
'use client';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { DocumentStatus } from '@/types';

interface OCRTextViewerProps {
    text: string | null | undefined;
    status?: DocumentStatus;
}

export function OCRTextViewer({ text, status }: OCRTextViewerProps) {
    const [copied, setCopied] = useState(false);

    // Treat null, undefined, and whitespace-only as "no text"
    const trimmed = text?.trim() ?? '';
    const hasText = trimmed.length > 0;

    const copyText = () => {
        navigator.clipboard.writeText(trimmed).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    if (!hasText) {
        const isPending = status === 'PENDING' || status === 'PROCESSING';
        const isDone = status === 'DONE';

        return (
            <Card className="flex flex-col items-center justify-center py-14 gap-3 text-center">
                <svg className="w-12 h-12 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0121 9.414V19a2 2 0 01-2 2z" />
                </svg>
                {isPending && (
                    <p className="text-slate-500 text-sm">OCR text will appear here once processing is complete</p>
                )}
                {isDone && (
                    <>
                        <p className="text-slate-400 text-sm font-medium">No text could be extracted</p>
                        <p className="text-slate-500 text-xs max-w-xs">
                            The document may contain only images, hand-writing, or empty pages.
                            Try uploading a higher quality scan.
                        </p>
                    </>
                )}
                {!isPending && !isDone && (
                    <p className="text-slate-500 text-sm">No OCR text available</p>
                )}
            </Card>
        );
    }

    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    const charCount = trimmed.length;

    return (
        <Card>
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="text-sm font-semibold text-white">Extracted Text</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {wordCount.toLocaleString()} words · {charCount.toLocaleString()} characters
                    </p>
                </div>
                <Button variant="secondary" size="sm" onClick={copyText}>
                    {copied ? (
                        <>
                            <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            Copied!
                        </>
                    ) : (
                        <>
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                            Copy
                        </>
                    )}
                </Button>
            </div>

            {/* Text content */}
            <div className="rounded-lg bg-slate-900/60 border border-white/5 p-4 max-h-96 overflow-y-auto">
                <pre className="text-sm text-slate-300 whitespace-pre-wrap font-mono leading-relaxed">
                    {trimmed}
                </pre>
            </div>
        </Card>
    );
}
