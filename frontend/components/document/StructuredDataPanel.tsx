'use client';

import React, { useState, useEffect } from 'react';
import { updateDocumentStructuredData } from '@/services/documentService';
import { AlertCircle, Plus, Trash2, Database, Layout, Clock } from 'lucide-react';

interface Field {
    label: string;
    value: string;
}

interface Section {
    title: string;
    records: Field[][];
}

interface StructuredData {
    name?: string | null;
    date?: string | null;
    document_type?: string | null;
    general_notes?: string | null;
    sections?: Section[];
}

// Add re-analysis helper to services if not exists
import { reanalyzeDocument } from '@/services/documentService';

export default function StructuredDataPanel({ 
    documentId, 
    initialData 
}: { 
    documentId: string; 
    initialData: StructuredData 
}) {
    const [data, setData] = useState<StructuredData>(initialData);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    useEffect(() => {
        setData(initialData || {});
    }, [initialData]);

    const [reanalyzing, setReanalyzing] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const success = await updateDocumentStructuredData(documentId, data);
            if (success) {
                setMessage({ type: 'success', text: 'Universal structure synced successfully!' });
            } else {
                setMessage({ type: 'error', text: 'Validation failed during sync.' });
            }
        } catch (err) {
            setMessage({ type: 'error', text: 'Network error or service unavailable.' });
        } finally {
            setSaving(false);
        }
    };

    const handleReanalyze = async () => {
        if (!window.confirm("This will overwrite current edits with fresh AI extraction. Proceed?")) return;
        setReanalyzing(true);
        setMessage(null);
        try {
            const result = await reanalyzeDocument(documentId);
            if (result && result.structuredData) {
                setData(result.structuredData);
                setMessage({ type: 'success', text: 'AI Re-analysis complete! New structure applied.' });
            } else {
                setMessage({ type: 'error', text: 'AI failed to re-analyze. Ensure the worker is active.' });
            }
        } catch (err) {
            setMessage({ type: 'error', text: 'Re-analysis service unreachable.' });
        } finally {
            setReanalyzing(false);
        }
    };

    const updateField = (field: keyof StructuredData, value: string) => {
        setData({ ...data, [field]: value || null });
    };

    const updateRecordField = (sIdx: number, rIdx: number, fIdx: number, value: string) => {
        const newSections = [...(data.sections || [])];
        if (newSections[sIdx]?.records[rIdx]?.[fIdx]) {
            newSections[sIdx].records[rIdx][fIdx] = {
                ...newSections[sIdx].records[rIdx][fIdx],
                value
            };
            setData({ ...data, sections: newSections });
        }
    };

    const InputField = ({ label, field, placeholder }: { label: string, field: keyof StructuredData, placeholder?: string }) => (
        <div className="space-y-1.5">
            <label className="block text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-bold ml-1">{label}</label>
            <input 
                type="text"
                value={(data[field] as string) || ''}
                onChange={(e) => updateField(field, e.target.value)}
                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/5 rounded-xl px-4 py-3 text-sm text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500/50 transition-all font-medium"
                placeholder={placeholder || "Not detected"}
            />
        </div>
    );

    const hasSections = (data.sections || []).length > 0;

    return (
        <div className="bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-white/10 rounded-2xl p-6 h-full flex flex-col shadow-xl dark:shadow-none overflow-hidden relative">
            {/* Header Area */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-violet-600 rounded-lg text-white shadow-lg shadow-violet-600/20">
                        <Database size={18} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Structured Analysis</h2>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest opacity-70">Unified Extraction Pipeline</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <button 
                        onClick={handleReanalyze}
                        disabled={reanalyzing || saving}
                        className={`px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                            reanalyzing
                            ? 'bg-slate-50 dark:bg-white/5 text-slate-400 border-slate-200 cursor-not-allowed'
                            : 'bg-white dark:bg-white/5 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-500/20 hover:bg-violet-50 dark:hover:bg-violet-500/10'
                        }`}
                    >
                        {reanalyzing ? 'Analyzing...' : 'Re-Run AI'}
                    </button>
                    <button 
                        onClick={handleSave}
                        disabled={saving || reanalyzing}
                        className={`px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                            saving 
                            ? 'bg-slate-100 dark:bg-white/5 text-slate-400 cursor-not-allowed' 
                            : 'bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-600/20 active:scale-95'
                        }`}
                    >
                        {saving ? 'Saving...' : 'Sync Changes'}
                    </button>
                </div>
            </div>

            {message && (
                <div className={`mb-6 p-4 rounded-xl text-xs font-bold border flex items-center gap-3 animate-in fade-in slide-in-from-top-2 ${
                    message.type === 'success' 
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20' 
                    : 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20'
                }`}>
                    <AlertCircle size={14} />
                    {message.text}
                </div>
            )}

            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-10 pb-10">
                
                {/* 1. Auto-Classification Block */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                        <Layout className="w-3 h-3 text-violet-500" />
                        <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">Document Classification</h3>
                    </div>
                    <div className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/5 rounded-2xl p-4 flex items-center justify-between group">
                        <div className="flex-1">
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1.5 opacity-60">AI Identified Template</p>
                            <input 
                                type="text"
                                value={data.document_type || ''}
                                onChange={(e) => updateField('document_type', e.target.value)}
                                className="w-full text-sm font-black text-slate-900 dark:text-white bg-transparent focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
                                placeholder="NO CLASSIFICATION DETECTED"
                            />
                        </div>
                        <div className="ml-4 p-2.5 bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-100 dark:border-white/5 group-hover:bg-violet-600 group-hover:text-white transition-all">
                            <Database size={16} />
                        </div>
                    </div>
                </div>

                {/* 2. Unified Dynamic Sections (THE HEART OF THE ENGINE) */}
                <div className="space-y-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Database className="w-3 h-3 text-violet-500" />
                        <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">Validated Sections</h3>
                    </div>

                    {hasSections ? (
                        <div className="space-y-10">
                            {(data.sections || []).map((section, sIdx) => (
                                <div key={sIdx} className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500" style={{ animationDelay: `${sIdx * 80}ms` }}>
                                    <div className="flex items-center gap-3">
                                        <div className="w-1.5 h-1.5 rounded-full bg-violet-600" />
                                        <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">{section.title || 'Untitled Section'}</h3>
                                        <div className="h-px flex-1 bg-slate-200 dark:bg-white/5" />
                                    </div>
                                    
                                    <div className="grid grid-cols-1 gap-5">
                                        {section.records.map((record, rIdx) => (
                                            <div key={rIdx} className="bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/5 rounded-2xl p-6 hover:shadow-xl hover:shadow-violet-600/5 hover:border-violet-200 dark:hover:border-violet-500/20 transition-all duration-300">
                                                {section.records.length > 1 && (
                                                    <div className="flex items-center gap-2 mb-4 opacity-40">
                                                        <span className="text-[9px] font-black text-violet-500 uppercase">Record #{rIdx + 1}</span>
                                                        <div className="h-px flex-1 bg-slate-200/50 dark:bg-white/5" />
                                                    </div>
                                                )}
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-6 gap-x-8">
                                                    {record.map((field, fIdx) => (
                                                        <div key={fIdx} className="space-y-1 group/field">
                                                            <label className="block text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest group-focus-within/field:text-violet-500 transition-colors">
                                                                {field.label}
                                                            </label>
                                                            <input 
                                                                type="text"
                                                                value={field.value || ''}
                                                                onChange={(e) => updateRecordField(sIdx, rIdx, fIdx, e.target.value)}
                                                                className="w-full bg-transparent text-sm font-bold text-slate-800 dark:text-slate-200 focus:outline-none placeholder:text-slate-300 border-b border-transparent focus:border-violet-500/20 pb-0.5"
                                                                placeholder="-"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 px-6 bg-slate-50 dark:bg-white/5 border-2 border-dashed border-slate-200 dark:border-white/5 rounded-3xl text-center">
                            <div className="p-4 bg-white dark:bg-slate-800 rounded-full shadow-lg mb-4 text-violet-500">
                                <Clock size={32} />
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Awaiting Deep Extraction</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[200px] mx-auto leading-relaxed"> No secondary sections discovered yet. Our AI is analyzing the document's structure.</p>
                        </div>
                    )}
                </div>

                {/* 3. Core Meta Block (Always available fallback) */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                        <Database className="w-3 h-3 text-violet-500" />
                        <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">Universal Metadata</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <InputField label="Primary Identity" field="name" placeholder="Entity Name" />
                        <InputField label="Timestamp Reference" field="date" placeholder="YYYY-MM-DD" />
                    </div>
                </div>

                {/* 4. General Notes */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                        <AlertCircle className="w-3 h-3 text-violet-500" />
                        <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">AI Executive Summary</h3>
                    </div>
                    <textarea 
                        value={data.general_notes || ''}
                        onChange={(e) => updateField('general_notes', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/5 rounded-2xl p-4 text-sm text-slate-700 dark:text-slate-300 focus:outline-none min-h-[120px] resize-none leading-relaxed"
                        placeholder="Additional context or miscellaneous discoveries..."
                    />
                </div>
            </div>

            <style jsx>{`
                .custom-scrollbar::-webkit-scrollbar {
                    width: 4px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: rgba(0, 0, 0, 0.05);
                    border-radius: 10px;
                }
                :global(.dark) .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: rgba(255, 255, 255, 0.05);
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: rgba(0, 0, 0, 0.1);
                }
                :global(.dark) .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: rgba(255, 255, 255, 0.1);
                }
            `}</style>
        </div>
    );
}
