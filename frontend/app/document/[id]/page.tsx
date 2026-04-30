'use client';
// app/document/[id]/page.tsx
// Legacy document view redirected to the new side-by-side review layout.

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui/Spinner';

export default function DocumentPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();

    useEffect(() => {
        if (id) {
            router.replace(`/review/${id}`);
        }
    }, [id, router]);

    return (
        <div className="flex items-center justify-center min-h-[80vh] bg-[#0f172a]">
            <div className="flex flex-col items-center gap-4">
                <Spinner size={12} />
                <p className="text-slate-400 text-sm font-medium animate-pulse">
                    Relocating to Review Mode...
                </p>
            </div>
        </div>
    );
}
