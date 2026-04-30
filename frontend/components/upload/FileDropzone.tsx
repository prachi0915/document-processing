'use client';
// components/upload/FileDropzone.tsx
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { uploadFiles } from '@/store/slices/uploadSlice';
import { Button } from '@/components/ui/Button';

const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export function FileDropzone() {
    const dispatch = useAppDispatch();
    const router = useRouter();
    const { uploading, error } = useAppSelector((s) => s.upload);
    const [dragOver, setDragOver] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files).filter(f => ACCEPTED.includes(f.type));
        setSelectedFiles(prev => [...prev, ...files]);
    }, []);

    const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []).filter(f => ACCEPTED.includes(f.type));
        setSelectedFiles(prev => [...prev, ...files]);
    };

    const removeFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleUpload = async () => {
        if (selectedFiles.length === 0) return;
        const result = await dispatch(uploadFiles(selectedFiles));
        if (uploadFiles.fulfilled.match(result)) {
            const batchId = (result.payload as any)[0]?.batch_id;
            if (batchId) {
                router.push(`/batch/${batchId}`);
            } else {
                router.push('/dashboard');
            }
        }
    };

    return (
        <div className="space-y-6">
            {/* Drop zone */}
            <label
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`
          group relative flex flex-col items-center justify-center gap-4
          w-full min-h-64 rounded-2xl border-2 border-dashed cursor-pointer
          transition-all duration-200
          ${dragOver
                        ? 'border-violet-400 bg-violet-100 dark:bg-violet-500/10'
                        : selectedFiles.length > 0
                            ? 'border-emerald-200 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-500/5'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-violet-300 dark:hover:border-violet-500/50 hover:bg-violet-50 dark:hover:bg-violet-500/5'}
        `}
            >
                <input type="file" multiple className="sr-only" accept={ACCEPTED.join(',')} onChange={handleFileInput} />

                {selectedFiles.length > 0 ? (
                    <div className="w-full px-6 py-4 space-y-3">
                        {selectedFiles.map((file, idx) => (
                            <div key={idx} className="flex items-center justify-between bg-white dark:bg-white/5 p-3 rounded-xl border border-slate-200 dark:border-white/5 shadow-sm dark:shadow-none">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center">
                                        <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0121 9.414V19a2 2 0 01-2 2z" />
                                        </svg>
                                    </div>
                                    <div className="text-left">
                                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">{file.name}</p>
                                        <p className="text-[10px] text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                                    </div>
                                </div>
                                <button 
                                    onClick={(e) => { e.preventDefault(); removeFile(idx); }}
                                    className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                                >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        ))}
                        <p className="text-center text-[10px] text-slate-500 pt-2 font-bold uppercase tracking-wider">
                            + Add more files or click upload below
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="w-16 h-16 rounded-2xl bg-violet-100 dark:bg-violet-500/20 flex items-center justify-center group-hover:bg-violet-200 dark:group-hover:bg-violet-500/30 transition-colors">
                            <svg className="w-8 h-8 text-violet-600 dark:text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                        </div>
                        <div className="text-center">
                            <p className="text-slate-900 dark:text-white font-medium">Drop multiple documents here</p>
                            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">or click to browse</p>
                        </div>
                        <p className="text-xs text-slate-500">Maximum 20 files per batch recommended</p>
                    </>
                )}
            </label>

            {/* Error */}
            {error && (
                <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                    {error}
                </div>
            )}

            {/* Upload button */}
            <Button
                onClick={handleUpload}
                disabled={selectedFiles.length === 0}
                loading={uploading}
                size="lg"
                className="w-full"
            >
                {uploading ? 'Processing Batch…' : `Process ${selectedFiles.length} Document${selectedFiles.length !== 1 ? 's' : ''}`}
            </Button>
        </div>
    );
}
