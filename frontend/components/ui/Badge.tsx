// components/ui/Badge.tsx
import { DocumentStatus } from '@/types';

const STATUS_STYLES: Record<DocumentStatus, string> = {
    PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-500/20 dark:text-yellow-300 border dark:border-yellow-500/30',
    PROCESSING: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 border dark:border-blue-500/30 animate-pulse',
    DONE: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 border dark:border-emerald-500/30',
    FAILED: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-300 border dark:border-red-500/30',
};

const STATUS_DOTS: Record<DocumentStatus, string> = {
    PENDING: 'bg-yellow-500 dark:bg-yellow-400',
    PROCESSING: 'bg-blue-500 dark:bg-blue-400',
    DONE: 'bg-emerald-500 dark:bg-emerald-400',
    FAILED: 'bg-red-500 dark:bg-red-400',
};

interface BadgeProps {
    status: DocumentStatus;
    size?: 'sm' | 'md' | 'lg';
}

export function StatusBadge({ status, size = 'md' }: BadgeProps) {
    const sizeClass = size === 'sm' ? 'text-xs px-2 py-0.5' : size === 'lg' ? 'text-sm px-4 py-1.5' : 'text-xs px-3 py-1';
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${sizeClass} ${STATUS_STYLES[status]}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOTS[status]} ${status === 'PROCESSING' ? 'animate-ping' : ''}`} />
            {status}
        </span>
    );
}
