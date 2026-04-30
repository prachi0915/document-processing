'use client';
// components/document/AnnotationCanvas.tsx
// Fabric.js canvas for annotating documents.
// Handles React StrictMode's double-effect invocation correctly by using
// an "active" flag and the fabricRef for disposal.

import { useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';

type Tool = 'select' | 'rect' | 'text' | 'draw';

// Keep a module-level WeakSet of canvas DOM elements that Fabric already owns,
// so we can skip re-init when StrictMode fires the effect a second time.
const initializedCanvases = new WeakSet<HTMLCanvasElement>();

export function AnnotationCanvas({ 
    imageUrl, 
    ocrMetadata 
}: { 
    imageUrl?: string; 
    ocrMetadata?: any;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fabricRef = useRef<{
        isDrawingMode: boolean;
        freeDrawingBrush: { width: number; color: string };
        add: (o: unknown) => void;
        clear: () => void;
        set: (k: string, v: unknown) => void;
        renderAll: () => void;
        dispose: () => void;
        setDimensions: (dim: { width: number; height: number }) => void;
        getObjects: (type?: string) => any[];
    } | null>(null);

    const [activeTool, setActiveTool] = useState<Tool>('select');
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const el = canvasRef.current;
        if (!el) return;

        if (initializedCanvases.has(el)) return;
        initializedCanvases.add(el);

        let disposed = false;

        import('fabric').then(({ Canvas, Image: FabricImage, Rect }) => {
            if (disposed || !canvasRef.current) return;

            const fc = new Canvas(canvasRef.current, {
                backgroundColor: '#0f172a',
                selection: true,
            });

            fabricRef.current = fc as any;

            if (imageUrl) {
                FabricImage.fromURL(imageUrl, { crossOrigin: 'anonymous' }).then((img) => {
                    if (disposed) return;
                    
                    const maxWidth = 720;
                    const scale = maxWidth / img.width!;
                    img.set({ scaleX: scale, scaleY: scale });
                    
                    fc.setDimensions({ 
                        width: img.width! * scale, 
                        height: img.height! * scale 
                    });
                    fc.add(img);
                    img.set('selectable', false);
                    fc.sendObjectToBack(img);

                    // Optional: Draw OCR boxes if metadata is provided
                    if (ocrMetadata && ocrMetadata.text) {
                        ocrMetadata.text.forEach((text: string, index: number) => {
                            if (text.trim() && ocrMetadata.level[index] === 5) {
                                const rect = new Rect({
                                    left: ocrMetadata.left[index] * scale,
                                    top: ocrMetadata.top[index] * scale,
                                    width: ocrMetadata.width[index] * scale,
                                    height: ocrMetadata.height[index] * scale,
                                    fill: 'rgba(0, 123, 255, 0.1)',
                                    stroke: '#8b5cf6',
                                    strokeWidth: 1,
                                    selectable: true,
                                    hasControls: false,
                                    data: { text, index }
                                });
                                fc.add(rect);
                            }
                        });
                    }

                    fc.renderAll();
                    setLoaded(true);
                }).catch(err => {
                    console.error("Failed to load image", err);
                    setError("Failed to load document image.");
                    setLoaded(true);
                });
            } else {
                fc.setDimensions({ width: 720, height: 480 });
                setLoaded(true);
            }
        }).catch(console.error);

        return () => {
            disposed = true;
            if (fabricRef.current) {
                try { fabricRef.current.dispose(); } catch { /* ignore */ }
                fabricRef.current = null;
                setLoaded(false);
            }
            // Allow re-init after a real unmount
            initializedCanvases.delete(el);
        };
    }, []);

    // Sync drawing mode when tool changes
    useEffect(() => {
        const fc = fabricRef.current;
        if (!fc) return;
        fc.isDrawingMode = activeTool === 'draw';
        if (activeTool === 'draw') {
            fc.freeDrawingBrush.width = 3;
            fc.freeDrawingBrush.color = '#8b5cf6';
        }
        fc.renderAll();
    }, [activeTool]);

    const addRect = async () => {
        const { Rect } = await import('fabric');
        const fc = fabricRef.current;
        if (!fc) return;
        fc.add(new Rect({
            left: 80, top: 80, width: 200, height: 120,
            fill: 'transparent', stroke: '#8b5cf6', strokeWidth: 2,
            rx: 4, ry: 4,
        }));
        fc.renderAll();
    };

    const addText = async () => {
        const { IText } = await import('fabric');
        const fc = fabricRef.current;
        if (!fc) return;
        fc.add(new IText('Annotation', {
            left: 100, top: 100, fontSize: 18,
            fill: '#c4b5fd', fontFamily: 'Inter, sans-serif',
        }));
        fc.renderAll();
    };

    const clearCanvas = () => {
        const fc = fabricRef.current;
        if (!fc) return;
        fc.clear();
        fc.set('backgroundColor', '#0f172a');
        fc.renderAll();
    };

    const TOOLS: { id: Tool; label: string; icon: string }[] = [
        { id: 'select', label: 'Select', icon: '↖' },
        { id: 'draw', label: 'Draw', icon: '✏️' },
    ];

    return (
        <Card>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h3 className="text-sm font-semibold text-white">Annotation Canvas</h3>
                <div className="flex items-center gap-2 flex-wrap">
                    {TOOLS.map((t) => (
                        <button key={t.id} onClick={() => setActiveTool(t.id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-mono transition-all ${activeTool === t.id
                                    ? 'bg-violet-600 text-white'
                                    : 'bg-white/5 text-slate-400 hover:bg-white/10'
                                }`}>
                            {t.icon} {t.label}
                        </button>
                    ))}
                    <button onClick={addRect}
                        className="px-2.5 py-1 rounded-md text-xs font-mono bg-white/5 text-slate-400 hover:bg-white/10">
                        ▭ Box
                    </button>
                    <button onClick={addText}
                        className="px-2.5 py-1 rounded-md text-xs font-mono bg-white/5 text-slate-400 hover:bg-white/10">
                        T Text
                    </button>
                    <button onClick={clearCanvas}
                        className="px-2.5 py-1 rounded-md text-xs font-mono bg-red-500/10 text-red-400 hover:bg-red-500/20">
                        Clear
                    </button>
                </div>
            </div>

            <div className="rounded-lg overflow-hidden border border-white/10 w-full overflow-x-auto">
                {!loaded && (
                    <div className="flex items-center justify-center h-48 bg-slate-900/60 text-slate-500 text-sm">
                        Loading canvas…
                    </div>
                )}
                <canvas ref={canvasRef} className={loaded ? 'block' : 'hidden'} />
            </div>

            <p className="text-xs text-slate-500 mt-3">
                Draw freehand, add bounding boxes, or place editable text labels.
            </p>
        </Card>
    );
}
