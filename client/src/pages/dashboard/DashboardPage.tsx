import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.js';
import { api } from '../../lib/apiClient.js';
import { formatMoney } from '../../lib/utils.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { CardSkeleton } from '../../components/ui/Skeleton.js';
import { InvoiceStatusBadge, ProjectStatusBadge } from '../../components/ui/Badge.js';
import { ArrowRight, ArrowUpRight, CheckCheck, CircleDollarSign, Clock3, FolderKanban, Plus, Sparkles, Target, Wallet } from 'lucide-react';
import { DashboardData } from './dashboard.types.js';
import { ClientDashboard } from './ClientDashboard.js';
const DashboardCharts = lazy(() => import('./DashboardCharts.js'));
import { PageErrorBoundary } from '../../components/ui/PageErrorBoundary.js';

function AnimatedNumber({ value, money }: { value: number; money?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); return; }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => { const progress = Math.min((now - start) / 850, 1); setShown(value * (1 - Math.pow(1 - progress, 3))); if (progress < 1) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span aria-label={money ? formatMoney(value, money) : String(value)}>{money ? formatMoney(shown, money) : Math.round(shown).toLocaleString()}</span>;
}
const dateLabel = (date: string) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const panel = 'bg-white border border-slate-200 rounded-2xl shadow-sm';
const empty = 'text-sm text-slate-500 text-center py-10 px-4 bg-slate-50/70 rounded-xl';

function WorkspaceDashboard() {
  const { activeOrg, currentRole, user } = useAuth();
  const owner = currentRole === 'OWNER';
  const query = useQuery({ queryKey: ['dashboard', activeOrg?.id, currentRole, user?.id], queryFn: () => api.get<DashboardData>('/organizations/dashboard'), staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: 30000 });
  if (query.error) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const data = query.data;
  const completion = data?.totalTasks ? Math.round(data.completedTasks / data.totalTasks * 100) : 0;
  const metrics = data ? [
    { label: owner ? 'Total paid' : 'Assigned tasks', value: owner ? data.financials?.paid || 0 : data.totalTasks, money: owner ? data.currency : undefined, icon: owner ? CircleDollarSign : Target, note: owner ? 'Recorded invoice payments' : 'Your current workload', color: 'text-blue-600 bg-blue-50' },
    { label: owner ? 'Outstanding' : 'Overdue tasks', value: owner ? data.financials?.outstanding || 0 : data.overdueTasks, money: owner ? data.currency : undefined, icon: owner ? Wallet : Clock3, note: owner ? 'Unpaid balances, including draft invoices' : 'Open tasks past their due date', color: 'text-amber-600 bg-amber-50' },
    { label: 'Active projects', value: data.activeProjects, icon: FolderKanban, note: `${data.totalProjects} ${data.totalProjects === 1 ? 'project' : 'projects'} in your workspace view`, color: 'text-[#535C91] bg-indigo-50' },
    { label: 'Tasks completed', value: data.completedTasks, icon: CheckCheck, note: `${completion}% of ${data.totalTasks} tasks completed`, color: 'text-emerald-600 bg-emerald-50' },
  ] : [];
  return <div className="space-y-6 pb-8 animate-in fade-in duration-500 motion-reduce:animate-none">
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#070F2B] via-[#15183F] to-[#1B1A55] p-6 sm:p-8 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-32 h-96 w-96 rounded-full border-[48px] border-white/[0.025]" />
      <div aria-hidden="true" className="pointer-events-none absolute right-28 -bottom-40 h-80 w-80 rounded-full border border-[#9290C3]/15" />
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-xl"><span className="inline-flex items-center gap-2 text-[11px] font-semibold text-indigo-200 bg-white/5 border border-white/10 px-3 py-1.5 rounded-full"><Sparkles className="w-3.5 h-3.5" />Your workspace, at a glance</span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-4">Welcome back, {user?.firstName || 'there'}<span className="text-[#9290C3]">.</span></h1>
          <p className="text-sm text-slate-300 leading-relaxed mt-2">Here's what?s happening at <strong className="font-medium text-white">{activeOrg?.name || 'your workspace'}</strong>. Keep your projects moving and your next steps in focus.</p>
          <div className="flex flex-wrap gap-3 mt-6"><Link to={owner ? '/projects' : '/tasks'} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#1B1A55] hover:bg-indigo-50 transition"><Plus className="w-4 h-4" />{owner ? 'Manage projects' : 'View my tasks'}</Link>
            <Link to={owner ? '/clients?action=add' : '/meetings'} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition">{owner ? 'Add Client' : 'View meetings'}<ArrowUpRight className="w-4 h-4" /></Link>
            {owner && <Link to="/team?action=add" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition">Add Team<Plus className="w-4 h-4" /></Link>}</div>
        </div>
        <div className="shrink-0 rounded-2xl border border-white/10 bg-white/5 p-5 md:w-60 backdrop-blur-sm"><div className="flex items-center justify-between text-xs text-indigo-200"><span>Task completion</span><Target className="w-4 h-4" /></div><div className="mt-3 flex items-end gap-2"><span className="text-4xl font-bold tracking-tight">{data ? completion : '-'}{data && <span className="text-xl text-[#9290C3]">%</span>}</span></div><div className="h-1.5 rounded-full bg-white/10 mt-4 overflow-hidden"><div className="h-full rounded-full bg-indigo-300 transition-all duration-1000 motion-reduce:transition-none" style={{ width: `${completion}%` }} /></div><p className="text-[11px] text-slate-400 mt-3">{data ? `${data.completedTasks} done / ${data.totalTasks - data.completedTasks} still in motion` : 'Loading your workspace...'}</p></div>
      </div>
    </section>
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {!data ? Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />) : metrics.map((m, i) => <div key={m.label} className={`${panel} p-5 hover:-translate-y-1 hover:shadow-md transition duration-300 motion-reduce:transform-none animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none`} style={{ animationDelay: `${i * 70}ms`, animationFillMode: 'both' }}><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">{m.label}</span><span className={`rounded-xl p-2.5 ${m.color}`}><m.icon className="w-4 h-4" /></span></div><p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#070F2B] mt-3 tabular-nums"><AnimatedNumber value={m.value} money={m.money} /></p><p className="text-[11px] text-slate-400 mt-2">{m.note}</p></div>)}
    </div>
    {!data ? <div className="grid lg:grid-cols-2 gap-5"><CardSkeleton /><CardSkeleton /></div> : <>
      <PageErrorBoundary title="Charts could not be loaded" message="Your dashboard totals and lists are still available. Reload to restore the charts."><Suspense fallback={<div className={`${panel} h-96 animate-pulse bg-slate-100`} />}><DashboardCharts data={data} owner={owner} /></Suspense></PageErrorBoundary>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5">
        <section className={`${panel} p-5 sm:p-6 min-w-0`}><div className="flex items-center justify-between gap-2 mb-5"><div><h2 className="text-base font-bold text-slate-900">Latest projects</h2><p className="text-xs text-slate-500 mt-1">Your 3 most recently created projects</p></div><Link to="/projects" className="flex items-center gap-1 text-xs font-semibold text-[#535C91] shrink-0">View all<ArrowRight className="w-3.5 h-3.5" /></Link></div>
          {!data.projects.length ? <p className={empty}>Your projects will appear here when you get started.</p> : <div className="divide-y divide-slate-100">{data.projects.map(p => { const percent = p.taskCount ? Math.round(p.doneCount / p.taskCount * 100) : 0; return <Link key={p.id} to={`/projects/${p.id}`} className="block py-4 first:pt-0 group"><div className="flex items-center gap-3"><span className="p-2.5 rounded-xl bg-indigo-50 text-[#535C91] shrink-0"><FolderKanban className="w-4 h-4" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800 truncate group-hover:text-[#535C91]">{p.name}</p><p className="text-[11px] text-slate-400 mt-1">{p.deadline ? `Due ${dateLabel(p.deadline)}` : 'No deadline set'} / {p.doneCount}/{p.taskCount} tasks</p></div><ProjectStatusBadge status={p.status} /></div><div className="mt-3 flex items-center gap-3 pl-12"><div className="h-1.5 bg-slate-100 rounded-full flex-1 overflow-hidden"><div className="h-full bg-[#535C91] rounded-full transition-all duration-1000" style={{ width: `${percent}%` }} /></div><span className="text-[10px] font-semibold text-slate-400 w-8 text-right">{percent}%</span></div></Link>; })}</div>}
        </section>
        <section className={`${panel} p-5 sm:p-6 min-w-0`}><div className="flex justify-between items-center mb-5"><div><h2 className="text-base font-bold text-slate-900">Latest tasks</h2><p className="text-xs text-slate-500 mt-1">Your 3 most recent open tasks</p></div><span className="p-2 rounded-xl bg-amber-50 text-amber-600"><Clock3 className="w-5 h-5" /></span></div>
          {!data.upcomingTasks.length ? <p className={empty}>All caught up. No open tasks to show.</p> : <div className="space-y-3">{data.upcomingTasks.map(t => { const overdue = !['DONE', 'COMPLETED'].includes(t.status) && !!t.dueDate && new Date(t.dueDate) < new Date(); return <Link key={t.id} to={`/tasks?projectId=${encodeURIComponent(t.projectId)}&taskId=${encodeURIComponent(t.id)}`} className="flex gap-3 p-3.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/30 transition"><span className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${overdue ? 'bg-rose-400' : 'bg-[#9290C3]'}`} /><div className="flex-1 min-w-0"><p className="text-sm font-semibold text-slate-700 truncate">{t.title}</p><div className="flex justify-between gap-2 mt-1.5 text-[11px]"><span className="text-slate-400 capitalize">{t.priority.toLowerCase()} priority</span><span className={overdue ? 'text-rose-500 font-medium' : 'text-slate-500'}>{overdue ? 'Overdue / ' : ''}{t.dueDate ? dateLabel(t.dueDate) : 'No due date'}</span></div></div></Link>; })}</div>}
          <Link to="/tasks" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#535C91]">Open task list<ArrowRight className="w-3.5 h-3.5" /></Link>
        </section>
      </div>
      {owner && <section className={`${panel} p-5 sm:p-6`}><div className="flex justify-between items-center mb-5"><h2 className="text-base font-bold text-slate-900">Latest invoices</h2><Link to="/invoices" className="text-xs font-semibold text-[#535C91] inline-flex gap-1 items-center">View all<ArrowRight className="w-3.5 h-3.5" /></Link></div>{!data.recentInvoices.length ? <p className={empty}>Create your first invoice to start tracking billing.</p> : <div className={`grid grid-cols-1 gap-3 ${data.recentInvoices.length === 1 ? '' : data.recentInvoices.length === 2 ? 'sm:grid-cols-2' : data.recentInvoices.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>{data.recentInvoices.slice(0, 4).map(i => <Link key={i.id} to={`/invoices/${i.id}`} className="p-4 border border-slate-100 bg-slate-50/50 rounded-xl hover:border-indigo-200 transition min-w-0"><div className="flex justify-between items-center gap-2"><span className="text-xs font-bold text-[#535C91] truncate">{i.number}</span><ArrowUpRight className="w-3.5 h-3.5 text-slate-400" /></div><p className="text-[11px] text-slate-500 truncate mt-1">{i.clientName}</p><p className="text-lg font-bold text-slate-800 my-3">{formatMoney(i.total, i.currency)}</p><InvoiceStatusBadge status={i.status} /></Link>)}</div>}</section>}
    </>}
  </div>;
}
export const DashboardPage: React.FC = () => {
  const { currentRole } = useAuth();
  return currentRole === 'CLIENT' ? <ClientDashboard /> : <WorkspaceDashboard />;
};
