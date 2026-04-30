"use client";

import React, { useState, useEffect } from 'react';

interface DataEditorProps {
    documentId: string;
    initialText: string;
    onSave: (newText: string) => Promise<void>;
    selectedText?: string;
    onTextChange?: (newVal: string) => void;
}

const DataEditor: React.FC<DataEditorProps> = ({ 
    documentId, 
    initialText, 
    onSave,
    selectedText,
    onTextChange 
}) => {
    const [text, setText] = useState(initialText);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        setText(initialText);
    }, [initialText]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await onSave(text);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="p-6 bg-white dark:bg-white/5 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 dark:border-white/10 h-full flex flex-col">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Review & Correct</h2>
                <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                        isSaving 
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed' 
                        : 'bg-violet-600 hover:bg-violet-700 dark:hover:bg-violet-500 text-white shadow-lg shadow-violet-600/20 active:scale-95'
                    }`}
                >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
            </div>

            <div className="mb-4">
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.2em] mb-3 ml-1">
                    Full Extracted Text
                </label>
                <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="w-full h-80 p-4 border border-slate-200 dark:border-white/5 rounded-2xl focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500/50 bg-slate-50 dark:bg-slate-950/50 text-slate-800 dark:text-slate-100 font-mono text-sm leading-relaxed resize-none shadow-inner dark:shadow-none"
                    placeholder="OCR results will appear here..."
                />
            </div>

            {selectedText && (
                <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl animate-in fade-in slide-in-from-bottom-2">
                    <span className="text-[10px] font-black text-amber-700 dark:text-amber-400 uppercase tracking-widest block mb-1">
                        Selected Region
                    </span>
                    <p className="text-amber-900 dark:text-amber-100 font-medium italic">"{selectedText}"</p>
                    <p className="text-[10px] text-amber-600 dark:text-amber-500/60 mt-2">
                        Tip: You can correct the full text in the editor above based on this region.
                    </p>
                </div>
            )}
            
            <div className="mt-auto pt-6 border-t border-slate-100 dark:border-white/5">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                    OCR corrections will directly update the backend database for future structured extraction steps.
                </p>
            </div>
        </div>
    );
};

export default DataEditor;
