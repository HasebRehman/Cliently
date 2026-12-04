import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, ChartNoAxesCombined } from 'lucide-react';
import { DashboardData } from './dashboard.types.js';
import { formatMoney } from '../../lib/utils.js';
import { Link } from 'react-router-dom';

const tip = { borderRadius: 14, border: '1px solid #e2e8f0', boxShadow: '0 12px 30px #070f2b12', fontSize: 12 };
export default function DashboardCharts({ data, owner }: { data: DashboardData; owner: boolean }) {
  const gradient = useId().replace(/:/g, '');
  const rate = data.totalTasks ? Math.round(data.completedTasks / data.totalTasks * 100) : 0;
  const segments = data.taskStatus.filter(s => s.value > 0);
  const financial = owner && data.billing;
  return <div className="dashboard-charts grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)] gap-5">
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div><h2 className="text-base font-bold text-slate-900">{financial ? 'Billing overview' : 'Task activity'}</h2>
          <p className="text-xs text-slate-500 mt-1">{financial ? `Invoice totals and payments / ${data.currency} / last 6 months` : 'Tasks added to your workload / last 14 days'}</p></div>
        <span className="rounded-xl bg-indigo-50 p-2 text-[#535C91]"><ChartNoAxesCombined className="w-5 h-5" /></span>
      </div>
      {financial && <div className="flex flex-wrap gap-5 text-xs text-slate-500 mt-5 mb-1"><span className="flex items-center gap-2"><i className="w-2 h-2 rounded-full bg-[#535C91]" />Invoice total</span><span className="flex items-center gap-2"><i className="w-2 h-2 rounded-full bg-blue-500" />Paid</span></div>}
      <div className="h-[270px] w-full mt-5" role="img" aria-label={financial ? 'Monthly invoice totals and paid amounts for the last six months. Hover or use arrow keys for details.' : 'Daily count of tasks added over the last fourteen days.'}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {financial ? <AreaChart data={data.billing!} margin={{ top: 12, right: 12, bottom: 0, left: 0 }} accessibilityLayer>
            <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#535C91" stopOpacity={0.23} /><stop offset="100%" stopColor="#535C91" stopOpacity={0.01} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#eef2f6" />
            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dy={8} minTickGap={18} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} width={54} tickFormatter={v => Intl.NumberFormat('en', { notation: 'compact' }).format(v)} />
            <Tooltip contentStyle={tip} formatter={(v, name) => [formatMoney(Number(v), data.currency), name === 'invoiced' ? 'Invoice total' : 'Payments']} />
            <Area type="monotone" dataKey="invoiced" stroke="#535C91" strokeWidth={3} fill={`url(#${gradient})`} animationDuration={1100} activeDot={{ r: 5, strokeWidth: 3, stroke: 'white' }} />
            <Area type="monotone" dataKey="paid" stroke="#3B82F6" strokeWidth={2.5} fill="transparent" animationBegin={150} animationDuration={1200} />
          </AreaChart> : <BarChart data={data.activity} margin={{ top: 12, right: 0, left: -28, bottom: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#eef2f6" />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} minTickGap={30} dy={8} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
            <Tooltip contentStyle={tip} cursor={{ fill: '#eef2ff' }} formatter={v => [v, 'Tasks added']} />
            <Bar dataKey="tasks" fill="#535C91" radius={[5, 5, 0, 0]} maxBarSize={25} animationDuration={1000} />
          </BarChart>}
        </ResponsiveContainer>
      </div>
      <p className="text-[11px] text-slate-400 mt-4">{financial ? 'Payments include partial payments, grouped by payment date. Invoice totals include drafts and exclude cancelled invoices.' : 'Counts include only tasks assigned to you. Dates are grouped in UTC.'}</p>
    </section>
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex justify-between items-center"><h2 className="text-base font-bold text-slate-900">Task distribution</h2><Link to="/tasks" aria-label="View all tasks" className="text-slate-400 hover:text-[#535C91]"><ArrowUpRight className="w-5 h-5" /></Link></div>
      <p className="text-xs text-slate-500 mt-1">A little progress, every day.</p>
      <div className="relative h-56" role="img" aria-label={`${data.completedTasks} of ${data.totalTasks} tasks completed, ${rate} percent. ${data.taskStatus.map(s => `${s.name}: ${s.value}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart>
          <Pie data={segments.length ? segments : [{ name: 'No tasks', value: 1, color: '#F1F5F9' }]} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="88%" paddingAngle={segments.length > 1 ? 5 : 0} cornerRadius={7} stroke="none" animationDuration={1100}>
            {(segments.length ? segments : [{ color: '#F1F5F9' }]).map((s, i) => <Cell key={i} fill={s.color} />)}
          </Pie>{segments.length > 0 && <Tooltip contentStyle={tip} />}
        </PieChart></ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-4xl font-extrabold tracking-tight text-[#070F2B]">{rate}%</span><span className="text-xs text-slate-500 mt-1">completed</span></div>
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-3">{data.taskStatus.map(s => <div key={s.name} className="flex items-center gap-2 text-xs"><span className="w-2 h-2 shrink-0 rounded-full" style={{ background: s.color }} /><span className="text-slate-500 flex-1">{s.name}</span><strong className="text-slate-800">{s.value}</strong></div>)}</div>
    </section>
  </div>;
}
