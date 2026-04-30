"use client";

import React, { useEffect, useRef } from 'react';
import * as fabric from 'fabric';
import { useTheme } from 'next-themes';

interface OCRWord {
    text: string;
    left: number;
    top: number;
    width: number;
    height: number;
    conf: number;
}

interface CanvasViewerProps {
    imageUrl: string;
    ocrData: any; // Pytesseract dict format
    onWordSelect: (word: OCRWord | null) => void;
    selectedWordIndex?: number;
}

const CanvasViewer: React.FC<CanvasViewerProps> = ({ 
    imageUrl, 
    ocrData, 
    onWordSelect,
    selectedWordIndex 
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fabricCanvas = useRef<fabric.Canvas | null>(null);
    const { resolvedTheme } = useTheme();

    useEffect(() => {
        if (!canvasRef.current || !imageUrl) return;

        let isMounted = true;

        // Initialize Fabric Canvas with interactive settings
        const canvas = new fabric.Canvas(canvasRef.current, {
            backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#f8fafc',
            selection: false,
            allowTouchScrolling: true,
        });
        fabricCanvas.current = canvas;

        // --- Zoom & Pan Logic ---
        canvas.on('mouse:wheel', function(opt) {
            const delta = opt.e.deltaY;
            let zoom = canvas.getZoom();
            zoom *= 0.999 ** delta;
            if (zoom > 20) zoom = 20;
            if (zoom < 0.01) zoom = 0.01;
            canvas.zoomToPoint(new fabric.Point(opt.e.offsetX, opt.e.offsetY), zoom);
            opt.e.preventDefault();
            opt.e.stopPropagation();
        });

        let isDragging = false;
        let lastPosX = 0;
        let lastPosY = 0;

        canvas.on('mouse:down', function(opt) {
            const evt = opt.e;
            if (evt.altKey === true || !opt.target) {
                isDragging = true;
                canvas.selection = false;
                lastPosX = evt.clientX;
                lastPosY = evt.clientY;
            }
        });

        canvas.on('mouse:move', function(opt) {
            if (isDragging) {
                const e = opt.e;
                const vpt = canvas.viewportTransform;
                vpt[4] += e.clientX - lastPosX;
                vpt[5] += e.clientY - lastPosY;
                canvas.requestRenderAll();
                lastPosX = e.clientX;
                lastPosY = e.clientY;
            }
        });

        canvas.on('mouse:up', function() {
            canvas.setViewportTransform(canvas.viewportTransform);
            isDragging = false;
            canvas.selection = true;
        });

        // Load Background Image
        fabric.Image.fromURL(imageUrl, { crossOrigin: 'anonymous' }).then((img) => {
            if (!isMounted) return;

            // Fit to Container Width (e.g., 900px or container size)
            const maxWidth = 900;
            const scale = maxWidth / img.width!;
            img.scale(scale);
            
            canvas.setDimensions({ 
                width: maxWidth, 
                height: img.height! * scale 
            });
            canvas.add(img);
            img.set('selectable', false);
            canvas.sendObjectToBack(img);

            // Draw OCR Bounding Boxes
            if (ocrData && ocrData.text) {
                ocrData.text.forEach((text: string, index: number) => {
                    if (!isMounted) return;
                    if (text.trim() && ocrData.level[index] === 5) {
                        const word: OCRWord = {
                            text,
                            left: ocrData.left[index] * scale,
                            top: ocrData.top[index] * scale,
                            width: ocrData.width[index] * scale,
                            height: ocrData.height[index] * scale,
                            conf: ocrData.conf[index]
                        };

                        const rect = new fabric.Rect({
                            left: word.left,
                            top: word.top,
                            width: word.width,
                            height: word.height,
                            fill: 'rgba(99, 102, 241, 0.15)', // Indigo glow
                            stroke: '#6366f1',
                            strokeWidth: 1.5,
                            rx: 2, ry: 2, // Rounded corners
                            selectable: true,
                            hasControls: false,
                            hasBorders: false,
                            hoverCursor: 'pointer',
                            data: { index, ...word }
                        });

                        canvas.add(rect);

                        rect.on('mousedown', () => {
                            onWordSelect(word);
                            // Highlight selected
                            canvas.getObjects('rect').forEach(obj => {
                                (obj as fabric.Rect).set({
                                    fill: 'rgba(99, 102, 241, 0.15)',
                                    stroke: '#6366f1',
                                    strokeWidth: 1.5
                                });
                            });
                            rect.set({
                                fill: 'rgba(168, 85, 247, 0.4)', // Purple highlight
                                stroke: '#a855f7',
                                strokeWidth: 2
                            });
                            canvas.renderAll();
                        });
                    }
                });
            }

            canvas.renderAll();
        });

        return () => {
            isMounted = false;
            canvas.dispose();
            fabricCanvas.current = null;
        };
    }, [imageUrl, ocrData, resolvedTheme]);

    const handleZoom = (type: 'in' | 'out' | 'reset') => {
        if (!fabricCanvas.current) return;
        const canvas = fabricCanvas.current;
        if (type === 'reset') {
            canvas.setZoom(1);
            canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        } else {
            let zoom = canvas.getZoom();
            zoom = type === 'in' ? zoom * 1.2 : zoom / 1.2;
            canvas.zoomToPoint(new fabric.Point(canvas.width! / 2, canvas.height! / 2), zoom);
        }
    };

    return (
        <div className="relative flex-1 h-full bg-slate-100 dark:bg-[#1e293b] flex flex-col items-center group transition-colors">
            {/* Toolbar */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex bg-white/90 dark:bg-white/10 backdrop-blur-xl p-1.5 rounded-2xl border border-slate-200 dark:border-white/20 shadow-xl transition-opacity opacity-0 group-hover:opacity-100">
                <button onClick={() => handleZoom('in')} className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl text-slate-700 dark:text-white transition-colors">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" /></svg>
                </button>
                <button onClick={() => handleZoom('out')} className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl text-slate-700 dark:text-white transition-colors">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" /></svg>
                </button>
                <div className="w-px bg-slate-200 dark:bg-white/10 mx-1" />
                <button onClick={() => handleZoom('reset')} className="px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl text-slate-700 dark:text-white text-[10px] font-bold uppercase tracking-wider transition-colors">
                    Reset
                </button>
                <div className="w-px bg-slate-200 dark:bg-white/10 mx-1" />
                <p className="px-2 py-2 text-[10px] text-slate-500 dark:text-slate-400 font-medium">Alt + Drag to Pan</p>
            </div>
            
            <div className="flex-1 w-full overflow-hidden flex justify-center p-8">
                <div className="shadow-2xl dark:shadow-[0_0_80px_rgba(0,0,0,0.5)] rounded-lg overflow-hidden h-fit transition-shadow">
                    <canvas ref={canvasRef} />
                </div>
            </div>
        </div>
    );
};

export default CanvasViewer;
