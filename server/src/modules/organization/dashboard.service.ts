import { prisma } from '../../lib/prisma.js';
import { TenantContext } from '../../types/express.js';

export async function getDashboard(ctx: TenantContext) {
  const owner = ctx.role === 'OWNER';
  const organizationId = ctx.organizationId;
  const membership = !owner ? await prisma.membership.findFirst({ where: { organizationId, userId: ctx.userId } }) : null;
  const projectIds = membership?.projectIds?.length ? membership.projectIds : membership?.projectId ? [membership.projectId] : [];
  const [org, projects, tasks, invoices] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { currency: true } }),
    prisma.project.findMany({ where: { organizationId, ...(!owner ? { id: { in: projectIds } } : {}) },
      select: { id: true, name: true, status: true, deadline: true, createdAt: true, updatedAt: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    prisma.task.findMany({ where: { organizationId, ...(!owner ? { OR: [{ assigneeId: ctx.userId }, { assigneeIds: { has: ctx.userId } }] } : {}) },
      select: { id: true, title: true, status: true, priority: true, dueDate: true, createdAt: true, projectId: true } }),
    owner ? prisma.invoice.findMany({ where: { organizationId }, select: { id: true, number: true, total: true, currency: true, status: true, issueDate: true, paidAt: true, createdAt: true, payments: { where: { organizationId }, select: { amount: true, paidAt: true } }, client: { select: { name: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }) : Promise.resolve([]),
  ]);
  // Work in minor currency units to avoid floating-point drift in financial cards.
  const cents = (value: unknown) => Math.round(Number(value) * 100);
  const sameCurrency = invoices.filter(i => i.currency === org.currency);
  const paidCents = (invoice: typeof invoices[number]) => invoice.payments?.length
    ? invoice.payments.reduce((sum, payment) => sum + cents(payment.amount), 0)
    : invoice.status === 'PAID' ? cents(invoice.total) : 0;
  const done = (status: string) => ['COMPLETED', 'DONE'].includes(status);
  const now = new Date();
  const counts = [
    { name: 'To do', value: tasks.filter(t => t.status === 'TODO').length, color: '#CBD5E1' },
    { name: 'In progress', value: tasks.filter(t => t.status === 'IN_PROGRESS').length, color: '#535C91' },
    { name: 'In review', value: tasks.filter(t => t.status === 'REVIEW').length, color: '#A5B4FC' },
    { name: 'Completed', value: tasks.filter(t => done(t.status)).length, color: '#2563EB' },
  ];
  const activity = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13 + i));
    return { date: day.toISOString().slice(0, 10), label: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), tasks: tasks.filter(t => t.createdAt.toISOString().slice(0, 10) === day.toISOString().slice(0, 10)).length };
  });
  const billing = owner ? Array.from({ length: 6 }, (_, i) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    const key = month.toISOString().slice(0, 7);
    const eligible = invoices.filter(inv => inv.currency === org.currency && inv.status !== 'CANCELLED');
    return { month: month.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      invoiced: eligible.filter(inv => inv.issueDate.toISOString().startsWith(key)).reduce((sum, inv) => sum + cents(inv.total), 0) / 100,
      paid: sameCurrency.reduce((sum, inv) => {
        if (inv.payments?.length) return sum + inv.payments.filter(payment => payment.paidAt.toISOString().startsWith(key)).reduce((amount, payment) => amount + cents(payment.amount), 0);
        return sum + (inv.status === 'PAID' && inv.paidAt?.toISOString().startsWith(key) ? cents(inv.total) : 0);
      }, 0) / 100 };
  }) : null;
  return {
    currency: org.currency,
    totalProjects: projects.length, activeProjects: projects.filter(p => p.status === 'ACTIVE').length,
    totalTasks: tasks.length, completedTasks: tasks.filter(t => done(t.status)).length,
    overdueTasks: tasks.filter(t => !done(t.status) && t.dueDate && t.dueDate < now).length,
    taskStatus: counts, activity, billing,
    financials: owner ? {
      paid: sameCurrency.reduce((sum, inv) => sum + paidCents(inv), 0) / 100,
      outstanding: sameCurrency.filter(i => ['DRAFT', 'SENT', 'VIEWED', 'OVERDUE'].includes(i.status)).reduce((sum, inv) => sum + Math.max(0, cents(inv.total) - paidCents(inv)), 0) / 100,
    } : null,
    projects: projects.slice(0, 3).map(p => {
      const projectTasks = tasks.filter(t => t.projectId === p.id);
      return { ...p, taskCount: projectTasks.length, doneCount: projectTasks.filter(t => done(t.status)).length };
    }),
    upcomingTasks: tasks.filter(t => !done(t.status)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id)).slice(0, 3),
    recentInvoices: owner ? invoices.slice(0, 4).map(i => ({ id: i.id, number: i.number, total: Number(i.total), currency: i.currency, status: i.status, clientName: i.client?.name || 'Client' })) : [],
  };
}
