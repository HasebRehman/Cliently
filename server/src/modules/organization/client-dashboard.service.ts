import { prisma } from '../../lib/prisma.js';
import { TenantContext } from '../../types/express.js';

export async function getClientDashboard(ctx: TenantContext) {
  const organizationId = ctx.organizationId;
  const [org, clients] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { currency: true } }),
    prisma.client.findMany({ where: { organizationId, userId: ctx.userId }, select: { id: true } }),
  ]);
  const clientIds = clients.map(c => c.id);
  const now = new Date();
  const [projects, invoices, meetings] = await Promise.all([
    prisma.project.findMany({ where: { organizationId, clientId: { in: clientIds } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, name: true, status: true, deadline: true,
        tasks: { select: { status: true } },
        milestones: { select: { id: true, title: true, status: true, approvalStatus: true } } } }),
    prisma.invoice.findMany({ where: { organizationId, clientId: { in: clientIds }, status: { not: 'DRAFT' } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, number: true, total: true, currency: true, status: true, dueDate: true, payments: { where: { organizationId }, select: { amount: true } } } }),
    prisma.meeting.findMany({ where: { companyId: organizationId,
      attendees: { some: { OR: [{ userId: ctx.userId }, { clientId: { in: clientIds } }] } },
      OR: [{ status: 'scheduled', endTime: { gte: now } }, { status: 'scheduled', endTime: null, startTime: { gte: now } }, { status: 'live', startTime: { gte: new Date(now.getTime() - 4 * 60 * 60 * 1000) } }] },
      orderBy: { startTime: 'asc' }, select: { id: true, title: true, startTime: true, status: true, project: { select: { name: true } } } }),
  ]);
  const cents = (value: unknown) => Math.round(Number(value) * 100);
  const paid = (i: typeof invoices[number]) => i.payments.length ? i.payments.reduce((sum, p) => sum + cents(p.amount), 0) : i.status === 'PAID' ? cents(i.total) : 0;
  const sameCurrency = invoices.filter(i => i.currency === org.currency);
  const projectCards = projects.map(p => ({ id: p.id, name: p.name, status: p.status, deadline: p.deadline,
    taskCount: p.tasks.length, doneCount: p.tasks.filter(t => ['DONE', 'COMPLETED'].includes(t.status)).length,
    reviewCount: p.milestones.filter(m => m.status === 'COMPLETED' && m.approvalStatus === 'PENDING').length }));
  return {
    currency: org.currency, totalProjects: projects.length, activeProjects: projects.filter(p => p.status === 'ACTIVE').length,
    completedProjects: projects.filter(p => p.status === 'COMPLETED').length,
    outstanding: sameCurrency.filter(i => ['SENT', 'VIEWED', 'OVERDUE'].includes(i.status)).reduce((sum, i) => sum + Math.max(0, cents(i.total) - paid(i)), 0) / 100,
    paid: sameCurrency.reduce((sum, i) => sum + paid(i), 0) / 100,
    pendingReviews: projectCards.reduce((sum, p) => sum + p.reviewCount, 0),
    upcomingMeetingCount: meetings.length, meetings: meetings.slice(0, 3),
    projects: projectCards.slice(0, 3),
    projectStatus: [
      { name: 'Active', value: projects.filter(p => p.status === 'ACTIVE').length, color: '#535C91' },
      { name: 'Completed', value: projects.filter(p => p.status === 'COMPLETED').length, color: '#2563EB' },
      { name: 'On hold', value: projects.filter(p => p.status === 'ON_HOLD').length, color: '#A5B4FC' },
      { name: 'Cancelled', value: projects.filter(p => p.status === 'CANCELLED').length, color: '#CBD5E1' },
    ],
    reviews: projects.flatMap(p => p.milestones.filter(m => m.status === 'COMPLETED' && m.approvalStatus === 'PENDING').map(m => ({ id: m.id, title: m.title, projectId: p.id, projectName: p.name }))).slice(0, 3),
    invoices: invoices.slice(0, 4).map(i => ({ id: i.id, number: i.number, total: Number(i.total), currency: i.currency, status: i.status, dueDate: i.dueDate })),
  };
}
