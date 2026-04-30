// components/ui/Card.tsx
import { ReactNode } from 'react';

interface CardProps {
    children: ReactNode;
    className?: string;
    hover?: boolean;
}

export function Card({ children, className = '', hover = false }: CardProps) {
    return (
        <div
            className={`
        rounded-xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-slate-800/60 shadow-sm dark:shadow-none backdrop-blur-sm p-5
        ${hover ? 'hover:border-violet-500/40 dark:hover:border-violet-500/40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-200 cursor-pointer' : ''}
        ${className}
      `}
        >
            {children}
        </div>
    );
}
