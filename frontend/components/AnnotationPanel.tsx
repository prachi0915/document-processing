"use client";

import React from 'react';

interface AnnotationPanelProps {
    ocrData: any;
    onSelect: (index: number) => void;
    selectedIndex?: number;
}

const AnnotationPanel: React.FC<AnnotationPanelProps> = ({ ocrData, onSelect, selectedIndex }) => {
    if (!ocrData || !ocrData.text) return null;

    return (
        <div className="h-full flex flex-col bg-white dark:bg-white/5 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-xl dark:shadow-2xl overflow-hidden rounded-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex justify-between items-center backdrop-blur-xl">
                <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Detected Regions</h2>
                <span className="text-[10px] bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400 px-2.5 py-1 rounded-full border border-violet-200 dark:border-violet-500/20 font-bold uppercase tracking-tight">
                    {ocrData.text.filter((t: string, i: number) => t.trim() && ocrData.level[i] === 5).length} words
                </span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                <div className="space-y-1.5">
                    {ocrData.text.map((text: string, index: number) => {
                        if (!text.trim() || ocrData.level[index] !== 5) return null;
                        
                        const isSelected = selectedIndex === index;
                        const confidence = ocrData.conf[index];

                        return (
                            <button
                                key={index}
                                onClick={() => onSelect(index)}
                                id={`ocr-word-${index}`}
                                className={`w-full text-left px-4 py-2.5 rounded-xl transition-all flex justify-between items-center group ${
                                    isSelected 
                                    ? 'bg-violet-600 text-white shadow-[0_0_20px_rgba(139,92,246,0.3)] scale-[1.02] z-10' 
                                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <span className={`truncate flex-1 font-medium ${isSelected ? 'text-white' : ''}`}>{text}</span>
                                <span className={`text-[10px] ml-4 font-bold ${isSelected ? 'text-white/80' : 'text-slate-400 dark:text-slate-600 group-hover:text-slate-600 dark:group-hover:text-slate-400 opacity-60'}`}>
                                    {Math.round(confidence)}%
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default AnnotationPanel;
