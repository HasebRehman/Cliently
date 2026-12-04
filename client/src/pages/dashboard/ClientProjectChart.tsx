import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ClientDashboardData } from './client-dashboard.types.js';
export default function ClientProjectChart({ data }: { data: ClientDashboardData }) {
  const segments = data.projectStatus.filter(p => p.value > 0);
  return <div className="dashboard-charts">
    <div className="relative h-56" role="img" aria-label={data.projectStatus.map(s => `${s.name}: ${s.value}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart>
        <Pie data={segments.length ? segments : [{ name: 'No projects', value: 1, color: '#F1F5F9' }]} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="88%" paddingAngle={segments.length > 1 ? 5 : 0} stroke="none" cornerRadius={6} animationDuration={1100}>
          {(segments.length ? segments : [{ color: '#F1F5F9' }]).map((s, i) => <Cell key={i} fill={s.color} />)}
        </Pie>{segments.length > 0 && <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />}
      </PieChart></ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-center items-center"><strong className="text-4xl font-extrabold text-[#070F2B]">{data.totalProjects}</strong><span className="text-xs text-slate-500 mt-1">total projects</span></div>
    </div>
    <div className="grid grid-cols-2 gap-x-5 gap-y-3">{data.projectStatus.map(s => <div key={s.name} className="flex gap-2 items-center text-xs"><span className="w-2 h-2 rounded-full" style={{ background: s.color }} /><span className="flex-1 text-slate-500">{s.name}</span><strong className="text-slate-800">{s.value}</strong></div>)}</div>
  </div>;
}
