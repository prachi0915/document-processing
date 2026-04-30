'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logout } from '@/store/slices/authSlice';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function Navbar() {
    const pathname = usePathname();
    const dispatch = useAppDispatch();
    const { user } = useAppSelector((s) => s.auth);

    return (
        <header className="fixed top-0 inset-x-0 z-50 h-16 border-b border-slate-200 dark:border-white/10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
            <div className="flex items-center justify-between h-full px-6">
                {/* Logo */}
                <Link href="/dashboard" className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
                        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0121 9.414V19a2 2 0 01-2 2z" />
                        </svg>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white tracking-tight">DocAI</span>
                </Link>

                {/* Nav links */}
                {user && (
                    <nav className="flex items-center gap-1">
                        {[
                            { href: '/dashboard', label: 'Dashboard' },
                            { href: '/upload', label: 'Upload' },
                            { href: '/analytics', label: 'Analytics' },
                        ].map(({ href, label }) => (
                            <Link
                                key={href}
                                href={href}
                                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${pathname?.startsWith(href)
                                        ? 'bg-violet-100 text-violet-700 border border-violet-200 dark:bg-violet-600/30 dark:text-violet-300 dark:border-violet-500/30'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                                    }`}
                            >
                                {label}
                            </Link>
                        ))}
                    </nav>
                )}

                {/* User Area */}
                <div className="flex items-center gap-4">
                    <ThemeToggle />
                    {user ? (
                        <div className="flex items-center gap-4">
                            <div className="text-right hidden sm:block">
                                <p className="text-xs font-bold text-slate-900 dark:text-white">{user.username}</p>
                                <p className="text-[10px] text-slate-500 uppercase">{user.role}</p>
                            </div>
                            <button 
                                onClick={() => dispatch(logout())}
                                className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                            >
                                Logout
                            </button>
                        </div>
                    ) : (
                        <Link href="/login" className="text-xs font-bold text-violet-400 hover:text-violet-300 transition-colors">
                            Login
                        </Link>
                    )}
                </div>
            </div>
        </header>
    );
}
