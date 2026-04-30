// components/dashboard/StatsRow.tsx
import { Document } from '@/types';

interface Stat {
    label: string;
    value: number;
    color: string;
}

export function StatsRow({ documents }: { documents: Document[] }) {
    const total = documents.length;
    const done = documents.filter((d) => d.status === 'DONE').length;
    const processing = documents.filter((d) => d.status === 'PROCESSING').length;
    const failed = documents.filter((d) => d.status === 'FAILED').length;
    const pending = documents.filter((d) => d.status === 'PENDING').length;

    const stats: Stat[] = [
        { label: 'Total', value: total, color: 'text-slate-900 dark:text-white' },
        { label: 'Done', value: done, color: 'text-emerald-600 dark:text-emerald-400' },
        { label: 'Processing', value: processing, color: 'text-blue-600 dark:text-blue-400' },
        { label: 'Pending', value: pending, color: 'text-yellow-600 dark:text-yellow-400' },
        { label: 'Failed', value: failed, color: 'text-red-600 dark:text-red-400' },
    ];

    return (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-8">
            {stats.map(({ label, value, color }) => (
                <div
                    key={label}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-800/60 shadow-sm dark:shadow-none backdrop-blur-sm p-4 text-center"
                >
                    <p className={`text-2xl font-bold ${color}`}>{value}</p>
                    <p className="text-xs text-slate-400 mt-1">{label}</p>
                </div>
            ))}
        </div>
    );
}
