'use client';

import React, { useEffect, useState } from 'react';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
    PieChart, Pie, Cell, AreaChart, Area 
} from 'recharts';
import { 
    Activity, CheckCircle2, AlertCircle, Clock, 
    ArrowUpRight, FileText, Pill, Package 
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { fetchAnalytics, AnalyticsSummary } from '@/services/analyticsService';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';

const COLORS = ['#6366f1', '#10b981', '#f43f5e', '#f59e0b'];

export default function AnalyticsPage() {
    const [data, setData] = useState<AnalyticsSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const { resolvedTheme } = useTheme();

    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetchAnalytics();
                setData(res);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    if (loading) return (
        <div className="flex items-center justify-center min-h-[80vh]">
            <Spinner size={12} />
        </div>
    );

    if (!data) return <div className="p-20 text-center text-slate-400">No analytics data available.</div>;

    const successCount = (data.status_distribution || []).find(s => s.status === 'DONE')?.count || 0;
    const successRate = data.totalDocuments > 0 ? (successCount / data.totalDocuments * 100).toFixed(1) : 0;

    return (
        <div className="max-w-7xl mx-auto px-6 py-10 space-y-8 animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">System Analytics</h1>
                <p className="text-slate-600 dark:text-slate-400 mt-2">Real-time insights across your document processing pipeline</p>
            </div>

            {/* KPI Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <KPICard 
                    title="Total Documents" 
                    value={data.totalDocuments} 
                    icon={<FileText className="text-blue-400" />}
                    trend="+12%"
                />
                <KPICard 
                    title="Success Rate" 
                    value={`${successRate}%`} 
                    icon={<CheckCircle2 className="text-emerald-400" />}
                    trend="Stable"
                />
                <KPICard 
                    title="Avg Processing" 
                    value={`${data.avgProcessingTime.toFixed(1)}s`} 
                    icon={<Clock className="text-amber-400" />}
                    trend="-2.4s"
                />
                <KPICard 
                    title="System Health" 
                    value="Optimal" 
                    icon={<Activity className="text-violet-400" />}
                    trend="99.9%"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Volume Trend */}
                <Card className="lg:col-span-2 p-6 flex flex-col gap-6 bg-white dark:bg-white/5 border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between">
                        <h3 className="font-bold text-slate-900 dark:text-white">Extraction Throughput</h3>
                        <span className="text-xs text-slate-500 uppercase font-black">Last 7 Days</span>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.dailyTrends}>
                                <defs>
                                    <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={resolvedTheme === 'dark' ? '#1e293b' : '#e2e8f0'} />
                                <XAxis dataKey="date" stroke="#64748b" fontSize={10} axisLine={false} tickLine={false} />
                                <YAxis stroke="#64748b" fontSize={10} axisLine={false} tickLine={false} />
                                <Tooltip 
                                    contentStyle={{ 
                                        backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#fff', 
                                        borderColor: resolvedTheme === 'dark' ? '#334155' : '#e2e8f0', 
                                        borderRadius: '12px', 
                                        fontSize: '12px',
                                        color: resolvedTheme === 'dark' ? '#fff' : '#0f172a'
                                    }}
                                    itemStyle={{ color: resolvedTheme === 'dark' ? '#fff' : '#0f172a' }}
                                />
                                <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                {/* Status Distribution */}
                <Card className="p-6 flex flex-col gap-6 bg-white dark:bg-white/5 border-slate-200 dark:border-white/10">
                    <h3 className="font-bold text-slate-900 dark:text-white">Status Health</h3>
                    <div className="h-[250px] w-full flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data.status_distribution || []}
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={5}
                                    dataKey="count"
                                    nameKey="status"
                                >
                                    {(data.status_distribution || []).map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip 
                                    contentStyle={{ 
                                        backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#fff', 
                                        borderColor: resolvedTheme === 'dark' ? '#334155' : '#e2e8f0', 
                                        borderRadius: '12px' 
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="space-y-2">
                        {(data.status_distribution || []).map((s, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                                    <span className="text-slate-500 dark:text-slate-400 capitalize">{s.status.toLowerCase()}</span>
                                </div>
                                <span className="text-slate-900 dark:text-white font-bold">{s.count}</span>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Top Medicines */}
                <Card className="p-6 space-y-6 bg-white dark:bg-white/5 border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                        <h3 className="font-bold text-slate-900 dark:text-white">Top Extracted Medicines</h3>
                    </div>
                    <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.topMedicines || []} layout="vertical">
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={resolvedTheme === 'dark' ? '#1e293b' : '#e2e8f0'} />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={10} width={100} />
                                <Tooltip 
                                    contentStyle={{ 
                                        backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#fff', 
                                        borderColor: resolvedTheme === 'dark' ? '#334155' : '#e2e8f0', 
                                        borderRadius: '12px' 
                                    }}
                                />
                                <Bar dataKey="count" fill="#818cf8" radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                {/* Top Products */}
                <Card className="p-6 space-y-6 bg-white dark:bg-white/5 border-slate-200 dark:border-white/10">
                    <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <h3 className="font-bold text-slate-900 dark:text-white">Most Processed Products (BMR)</h3>
                    </div>
                    <div className="space-y-1">
                        {(data.topProducts || []).map((p, idx) => (
                            <div key={idx} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-white/5 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition-all shadow-sm dark:shadow-none">
                                <span className="text-sm text-slate-700 dark:text-slate-200 font-medium">{p.name}</span>
                                <div className="flex items-center gap-3">
                                    <span className="text-xs text-slate-500">{p.count} records</span>
                                    <ArrowUpRight className="w-3 h-3 text-slate-400 dark:text-slate-600" />
                                </div>
                            </div>
                        ))}
                        {(data.topProducts || []).length === 0 && (
                            <div className="py-20 text-center text-slate-500 text-xs italic">
                                NO MANUFACTURING DATA DETECTED
                            </div>
                        )}
                    </div>
                </Card>
            </div>
        </div>
    );
}

function KPICard({ title, value, icon, trend }: { title: string, value: string | number, icon: React.ReactNode, trend: string }) {
    return (
        <Card className="p-6 relative overflow-hidden group bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 shadow-lg transition-all hover:shadow-xl hover:translate-y-[-2px]">
            <div className="absolute top-0 right-0 w-24 h-24 bg-slate-100 dark:bg-white/5 rounded-bl-full -mr-8 -mt-8 transition-all group-hover:scale-110" />
            <div className="flex flex-col gap-4 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center">
                    {icon}
                </div>
                <div>
                    <p className="text-xs text-slate-500 dark:text-slate-500 font-bold uppercase tracking-wider">{title}</p>
                    <div className="flex items-baseline gap-3 mt-1">
                        <h4 className="text-2xl font-black text-slate-900 dark:text-white">{value}</h4>
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-500/20">
                            {trend}
                        </span>
                    </div>
                </div>
            </div>
        </Card>
    );
}
