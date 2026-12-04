import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { TenantContext } from '../../types/express.js';
import { AppError } from '../../middlewares/errorHandler.js';

// Only product events belong in the feed; authentication/audit details stay private.
const events: Record<string, [string, string]> = {
  CLIENT_CREATED: ['Client added', 'added a client'], CLIENT_UPDATED: ['Client updated', 'updated a client'],
  CLIENT_ARCHIVED: ['Client archived', 'archived a client'], CLIENT_DELETED: ['Client deleted', 'deleted a client'],
  CLIENT_PORTAL_INVITE_SENT: ['Client invitation sent', 'sent a client portal invitation'],
  INVITE_CREATED: ['Team invitation sent', 'invited someone to the workspace'], INVITE_ACCEPTED: ['Invitation accepted', 'accepted a workspace invitation'], INVITE_REVOKED: ['Invitation revoked', 'revoked a workspace invitation'],
  MEMBER_UPDATED: ['Team member updated', 'updated a team member'], MEMBER_REMOVED: ['Team member removed', 'removed a team member'], MEMBER_ROLE_CHANGED: ['Team role changed', 'changed a team member role'],
  ORG_SETTINGS_UPDATED: ['Workspace updated', 'updated workspace settings'],
  PROJECT_CREATED: ['Project created', 'created a project'], PROJECT_UPDATED: ['Project updated', 'updated a project'], PROJECT_DELETED: ['Project deleted', 'deleted a project'],
  MILESTONE_CREATED: ['Milestone added', 'added a project milestone'], MILESTONE_UPDATED: ['Milestone updated', 'updated a milestone'], MILESTONE_DELETED: ['Milestone deleted', 'deleted a milestone'],
  MILESTONE_APPROVED: ['Milestone approved', 'approved a milestone'], MILESTONE_REVISION_REQUESTED: ['Revision requested', 'requested a milestone revision'],
  INVOICE_CREATED: ['Invoice created', 'created an invoice'], INVOICE_UPDATED: ['Invoice updated', 'updated an invoice'], INVOICE_DELETED: ['Invoice deleted', 'deleted an invoice'],
  INVOICE_STATUS_CHANGED: ['Invoice status updated', 'updated an invoice status'],
  INVOICE_SENT: ['Invoice sent', 'sent an invoice'], INVOICE_RESENT: ['Invoice resent', 'resent an invoice'], INVOICE_CANCELLED: ['Invoice cancelled', 'cancelled an invoice'], INVOICE_DUPLICATED: ['Invoice created', 'created an invoice'],
  TASK_CREATED: ['Task created', 'created a task'], TASK_UPDATED: ['Task updated', 'updated a task'], TASK_DELETED: ['Task deleted', 'deleted a task'],
  MEETING_SCHEDULED: ['Meeting scheduled', 'scheduled a meeting'], MEETING_STARTED: ['Meeting started', 'started a meeting'], MEETING_ENDED: ['Meeting ended', 'ended a meeting'],
  MESSAGE_SENT: ['New message', 'sent a message'], GROUP_CREATED: ['Group created', 'created a group conversation'], GROUP_UPDATED: ['Group updated', 'updated a group conversation'],
};

async function notificationScope(ctx: TenantContext) {
  const membership = await prisma.membership.findUnique({ where: { userId_organizationId: { userId: ctx.userId, organizationId: ctx.organizationId } } });
  if (!membership || membership.role !== ctx.role) throw new AppError('Workspace access has changed.', 403, 'FORBIDDEN');
  // Even owners may only see conversations they participate in.
  const rooms = await prisma.chatRoom.findMany({ where: { organizationId: ctx.organizationId, participants: { some: { userId: ctx.userId } } }, select: { id: true } });
  const scope: Prisma.ActivityLogWhereInput[] = [{ entity: 'CHAT_ROOM', entityId: { in: rooms.map(r => r.id) } }];
  if (ctx.role === 'OWNER') {
    scope.push({ entity: { in: ['CLIENT', 'INVITE', 'MEMBERSHIP', 'ORGANIZATION', 'PROJECT', 'INVOICE', 'TASK', 'MEETING'] } });
  } else {
    const clients = ctx.role === 'CLIENT' ? await prisma.client.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId, status: 'ACTIVE' }, select: { id: true } }) : [];
    const clientIds = clients.map(c => c.id);
    const assignedIds = [...new Set([...(membership.projectIds || []), ...(membership.projectId ? [membership.projectId] : [])])];
    const projects = await prisma.project.findMany({ where: { organizationId: ctx.organizationId, ...(ctx.role === 'CLIENT' ? { clientId: { in: clientIds } } : { id: { in: assignedIds } }) }, select: { id: true } });
    const projectIds = projects.map(p => p.id);
    const tasks = await prisma.task.findMany({ where: { organizationId: ctx.organizationId, ...(ctx.role === 'CLIENT' ? { projectId: { in: projectIds } } : { OR: [{ assigneeId: ctx.userId }, { assigneeIds: { has: ctx.userId } }] }) }, select: { id: true } });
    const meetings = await prisma.meeting.findMany({ where: { companyId: ctx.organizationId, OR: [{ createdById: ctx.userId }, { attendees: { some: { OR: [{ userId: ctx.userId }, ...(clientIds.length ? [{ clientId: { in: clientIds } }] : [])] } } }] }, select: { id: true } });
    scope.push({ entity: 'PROJECT', entityId: { in: projectIds } }, { entity: 'TASK', entityId: { in: tasks.map(t => t.id) } }, { entity: 'MEETING', entityId: { in: meetings.map(m => m.id) } });
    if (ctx.role === 'MEMBER') scope.push({ entity: 'MEMBERSHIP', entityId: membership.id, action: { in: ['MEMBER_UPDATED', 'MEMBER_ROLE_CHANGED'] } });
    if (ctx.role === 'CLIENT') {
      const invoices = await prisma.invoice.findMany({ where: { organizationId: ctx.organizationId, clientId: { in: clientIds }, status: { not: 'DRAFT' } }, select: { id: true } });
      scope.push({ entity: 'INVOICE', entityId: { in: invoices.map(i => i.id) }, action: { in: ['INVOICE_SENT', 'INVOICE_RESENT', 'INVOICE_CANCELLED', 'INVOICE_STATUS_CHANGED'] } });
    }
  }
  return { membership, where: { organizationId: ctx.organizationId, action: { in: Object.keys(events) }, OR: scope } satisfies Prisma.ActivityLogWhereInput };
}

export async function listNotifications(ctx: TenantContext, page = 1, limit = 10) {
  const { membership, where } = await notificationScope(ctx);
  const snapshotAt = new Date();
  const visible: Prisma.ActivityLogWhereInput = { AND: [where, { createdAt: { lte: snapshotAt } }] };
  const [rows, total, unseenCount] = await Promise.all([
    prisma.activityLog.findMany({ where: visible, select: { id: true, entity: true, entityId: true, action: true, createdAt: true, user: { select: { firstName: true, lastName: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit, skip: (page - 1) * limit }),
    prisma.activityLog.count({ where: visible }),
    prisma.activityLog.count({ where: { AND: [visible, { createdAt: { gt: membership.notificationsSeenAt || new Date(0) } }] } }),
  ]);
  const taskIds = rows.filter(r => r.entity === 'TASK').map(r => r.entityId).filter((id): id is string => Boolean(id));
  const tasks = taskIds.length ? await prisma.task.findMany({ where: { organizationId: ctx.organizationId, id: { in: taskIds } }, select: { id: true, projectId: true } }) : [];
  const items = rows.map(row => {
    const [title, description] = events[row.action];
    const actor = row.user ? [row.user.firstName, row.user.lastName].filter(Boolean).join(' ') : 'A workspace user';
    const id = encodeURIComponent(row.entityId || '');
    const deleted = row.action.endsWith('_DELETED');
    let href = '/notifications';
    if (row.entity === 'PROJECT') href = deleted || !id ? '/projects' : `/projects/${id}`;
    if (row.entity === 'CLIENT') href = deleted || !id ? '/clients' : `/clients/${id}`;
    if (row.entity === 'INVOICE') href = deleted || !id ? '/invoices' : `/invoices/${id}`;
    if (row.entity === 'INVITE' || row.entity === 'MEMBERSHIP') href = '/team';
    if (row.entity === 'ORGANIZATION') href = '/settings';
    if (row.entity === 'MEETING') href = '/meetings';
    if (row.entity === 'CHAT_ROOM') href = id ? `/chat?roomId=${id}` : '/chat';
    if (row.entity === 'TASK') {
      const task = tasks.find(t => t.id === row.entityId);
      href = ctx.role === 'CLIENT' ? (task ? `/projects/${encodeURIComponent(task.projectId)}` : '/projects') : (task ? `/tasks?projectId=${encodeURIComponent(task.projectId)}&taskId=${id}` : '/tasks');
    }
    return { id: row.id, title, description: `${actor} ${description}.`, category: row.entity, href, createdAt: row.createdAt.toISOString(), isUnseen: !membership.notificationsSeenAt || row.createdAt > membership.notificationsSeenAt };
  });
  return { items, unseenCount, seenThrough: snapshotAt.toISOString(), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function seeNotifications(ctx: TenantContext, through: string) {
  const cutoff = new Date(Math.min(new Date(through).getTime(), Date.now()));
  await prisma.membership.updateMany({ where: { userId: ctx.userId, organizationId: ctx.organizationId, OR: [{ notificationsSeenAt: null }, { notificationsSeenAt: { lt: cutoff } }] }, data: { notificationsSeenAt: cutoff } });
  return { seenThrough: cutoff.toISOString() };
}

// Notification recording must not turn an already-completed user action into a failed request.
export async function recordNotificationActivities(ctx: TenantContext, entries: { action: string; entity: string; entityId: string }[]) {
  try {
    await prisma.activityLog.createMany({ data: entries.map(entry => ({ ...entry, userId: ctx.userId, organizationId: ctx.organizationId })) });
  } catch {
    console.warn('Unable to record workspace notification activity.');
  }
}
