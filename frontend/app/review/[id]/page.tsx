"use client";

import React, { useEffect, useState, use } from 'react';
import { getDocument, updateDocumentText } from '@/services/documentService';
import { Document } from '@/types';
import StructuredDataPanel from '@/components/document/StructuredDataPanel';
import CanvasViewer from '@/components/CanvasViewer';
import AnnotationPanel from '@/components/AnnotationPanel';
import DataEditor from '@/components/DataEditor';
import { useRouter } from 'next/navigation';
import { useDocumentStatus } from '@/services/websocketService';
import { DocumentStatus } from '@/types';
import { Spinner } from '@/components/ui/Spinner';
import { FileText, ExternalLink } from 'lucide-react';
import Link from 'next/link';

export default function DocumentReviewPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [doc, setDoc] = useState<Document | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedWord, setSelectedWord] = useState<any>(null);
    const [selectedIndex, setSelectedIndex] = useState<number | undefined>();
    const [activeTab, setActiveTab] = useState<'text' | 'structured'>('structured');
    const router = useRouter();

    useEffect(() => {
        const fetchDoc = async () => {
            try {
                const data = await getDocument(id);
                setDoc(data);
            } catch (err) {
                console.error("Failed to fetch document", err);
            } finally {
                setLoading(false);
            }
        };
        fetchDoc();
    }, [id]);

    // WebSocket Status Logic
    const shouldSubscribe = doc && doc.status !== 'DONE' && doc.status !== 'FAILED';
    const { status: wsStatus } = useDocumentStatus(
        shouldSubscribe ? id : null,
        {
            onStatusChange: (newStatus: DocumentStatus) => {
                if (doc) setDoc({ ...doc, status: newStatus });
                if (newStatus === 'DONE') {
                    // Re-fetch to get extracted data
                    getDocument(id).then(data => data && setDoc(data));
                }
            },
        }
    );

    const activeStatus = wsStatus ?? doc?.status;

    const handleSave = async (newText: string) => {
        if (!doc) return;
        const success = await updateDocumentText(doc.id, newText);
        if (success) {
            setDoc({ ...doc, extractedText: newText });
            alert("Changes saved successfully!");
        }
    };

    const handleWordSelect = (word: any) => {
        setSelectedWord(word);
        if (word && word.index !== undefined) {
            setSelectedIndex(word.index);
        }
    };

    const handlePanelSelect = (index: number) => {
        setSelectedIndex(index);
        if (doc?.ocrMetadata?.text) {
            setSelectedWord({
                text: doc.ocrMetadata.text[index],
                index: index
            });
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
    );

    if (!doc) return (
        <div className="p-8 text-center bg-red-50 text-red-600 border border-red-100 rounded-xl max-w-lg mx-auto mt-20 shadow-xl animate-in zoom-in duration-300">
            <h1 className="text-2xl font-bold mb-2">Document Not Found</h1>
            <p className="opacity-80">The document you're looking for doesn't exist or is inaccessible.</p>
        </div>
    );

    return (
        <div className="flex flex-col h-screen bg-slate-50 dark:bg-[#0f172a] overflow-hidden font-sans transition-colors">
            {/* Header */}
            <header className="px-8 py-4 bg-white/80 dark:bg-white/5 backdrop-blur-md border-b border-slate-200 dark:border-white/10 flex justify-between items-center shadow-lg z-10">
                <div className="flex items-center gap-4">
                    <button 
                        onClick={() => router.back()}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-slate-500 dark:text-slate-400 transition-colors"
                    >
                        ← Back
                    </button>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">{doc.filename}</h1>
                        <p className="text-xs text-slate-500">Intelligent Verification & Correction</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className={`px-4 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase border ${
                        doc.status === 'DONE' 
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20' 
                        : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20'
                    }`}>
                        • {doc.status}
                    </div>
                </div>
            </header>

            {/* Main Layout */}
            <main className="flex flex-1 overflow-hidden p-6 gap-6">
                
                {/* Canvas Viewer (Left) */}
                <div className="flex-1 flex flex-col bg-white/50 dark:bg-white/5 backdrop-blur-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/10 relative">
                    {activeStatus !== 'DONE' ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-slate-100/50 dark:bg-slate-900/40">
                            <div className="relative mb-8">
                                <Spinner size={20} />
                                <div className="absolute inset-0 m-auto w-12 h-12 bg-violet-600/20 rounded-full blur-xl animate-pulse" />
                            </div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                                {activeStatus === 'PROCESSING' ? 'Analyzing Document...' : 'Queued for Analysis'}
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                                {activeStatus === 'PROCESSING' 
                                    ? 'Our AI is currently performing OCR and structured data extraction.' 
                                    : 'Waiting for an available worker to start processing.'}
                            </p>
                            <div className="mt-8 w-full max-w-sm h-1.5 bg-slate-200 dark:bg-white/5 rounded-full overflow-hidden">
                                <div className="h-full bg-violet-600 animate-[loading_2s_infinite]" />
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-auto custom-scrollbar p-1">
                            <CanvasViewer 
                                imageUrl={doc.presignedUrl || ''} 
                                ocrData={doc.ocrMetadata}
                                onWordSelect={handleWordSelect}
                                selectedWordIndex={selectedIndex}
                            />
                        </div>
                    )}
                </div>

                {/* Side Panels (Right) */}
                <div className={`flex-[1.2] flex flex-col gap-6 min-w-[550px] transition-opacity duration-500 ${activeStatus === 'DONE' ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                    
                    {/* Intelligent Analysis Report Button */}
                    <Link 
                        href={`/review/${id}/summary`}
                        className="flex items-center justify-between p-6 bg-gradient-to-br from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 text-white rounded-3xl shadow-xl shadow-violet-600/20 group transition-all active:scale-[0.98] border border-white/10"
                    >
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-white/10 rounded-2xl group-hover:scale-110 transition-transform">
                                <FileText className="w-6 h-6" />
                            </div>
                            <div className="text-left">
                                <h3 className="text-sm font-black uppercase tracking-widest">Intelligent Report</h3>
                                <p className="text-[10px] text-white/70 font-bold uppercase tracking-widest mt-0.5">Summary & Insights</p>
                            </div>
                        </div>
                        <ExternalLink className="w-5 h-5 opacity-50 group-hover:opacity-100 transition-opacity" />
                    </Link>

                    {/* Tabs Control */}
                    <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-2xl border border-slate-200 dark:border-white/5 shadow-inner dark:shadow-none">
                        <button 
                            onClick={() => setActiveTab('structured')}
                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'structured' ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-lg' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                            STRUCTURED DATA
                        </button>
                        <button 
                            onClick={() => setActiveTab('text')}
                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'text' ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-lg' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                            FULL TEXT
                        </button>
                    </div>

                    {/* Active Tab Panel */}
                    <div className="flex-1 overflow-hidden">
                        {activeTab === 'text' ? (
                            <DataEditor 
                                documentId={doc.id}
                                initialText={doc.extractedText || ''}
                                onSave={handleSave}
                                selectedText={selectedWord?.text}
                            />
                        ) : (
                            <StructuredDataPanel 
                                documentId={doc.id}
                                initialData={doc.structuredData || {}}
                            />
                        )}
                    </div>


                </div>

            </main>
        </div>
    );
}

// Custom CSS should be added to globals.css for custom-scrollbar
