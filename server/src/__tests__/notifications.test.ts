import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { listNotifications, seeNotifications, recordNotificationActivities } from '../modules/notifications/notification.service.js';
import notificationRoutes from '../modules/notifications/notification.routes.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import { env } from '../config/env.js';
vi.mock('../lib/prisma.js', () => ({ prisma: {
 membership: { findUnique: vi.fn(), updateMany: vi.fn() }, refreshToken: { findUnique: vi.fn() },
 chatRoom: { findMany: vi.fn() }, client: { findMany: vi.fn() }, project: { findMany: vi.fn() }, task: { findMany: vi.fn() }, meeting: { findMany: vi.fn() }, invoice: { findMany: vi.fn() },
 activityLog: { findMany: vi.fn(), count: vi.fn(), createMany: vi.fn() },
} }));
const ctx = { organizationId: 'org', userId: 'user', role: 'OWNER' as const };
beforeEach(() => {
 vi.clearAllMocks();
 vi.mocked(prisma.membership.findUnique).mockResolvedValue({ id: 'membership', role: 'OWNER', projectId: 'legacy', projectIds: ['assigned'], notificationsSeenAt: new Date('2026-01-01') } as any);
 for (const model of [prisma.chatRoom, prisma.client, prisma.project, prisma.task, prisma.meeting, prisma.invoice]) vi.mocked(model.findMany as any).mockResolvedValue([]);
 vi.mocked(prisma.activityLog.findMany).mockResolvedValue([]);
 vi.mocked(prisma.activityLog.count).mockResolvedValue(0);
 vi.mocked(prisma.membership.updateMany).mockResolvedValue({ count: 1 });
 vi.mocked(prisma.refreshToken.findUnique).mockResolvedValue({ id: 'session', userId: 'user', revokedAt: null, expiresAt: new Date('2099-01-01') } as any);
});
it('excludes finance for members and scopes projects, tasks, meetings and private conversations on the server', async () => {
 vi.mocked(prisma.membership.findUnique).mockResolvedValue({ id: 'membership', role: 'MEMBER', projectIds: ['assigned'], projectId: 'legacy', notificationsSeenAt: null } as any);
 vi.mocked(prisma.project.findMany).mockResolvedValue([{ id: 'assigned' }] as any);
 vi.mocked(prisma.task.findMany).mockResolvedValue([{ id: 'own-task' }] as any);
 await listNotifications({ ...ctx, role: 'MEMBER' });
 expect(prisma.invoice.findMany).not.toHaveBeenCalled();
 expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', id: { in: ['assigned', 'legacy'] } } }));
 expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', OR: [{ assigneeId: 'user' }, { assigneeIds: { has: 'user' } }] } }));
 const where = vi.mocked(prisma.activityLog.findMany).mock.calls[0][0]!.where!;
 expect((where.AND as any[])[0]).toMatchObject({ organizationId: 'org' });
 const allowed = (where.AND as any[])[0].OR;
 expect(allowed.some((item: any) => item.entity === 'INVOICE')).toBe(false);
 expect(allowed).toContainEqual({ entity: 'TASK', entityId: { in: ['own-task'] } });
 expect(prisma.chatRoom.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', participants: { some: { userId: 'user' } } } }));
});
it('limits clients to their own active portal and issued invoices without exposing draft history', async () => {
 vi.mocked(prisma.membership.findUnique).mockResolvedValue({ id: 'm', role: 'CLIENT', projectIds: [] } as any);
 vi.mocked(prisma.client.findMany).mockResolvedValue([{ id: 'linked-client' }] as any);
 vi.mocked(prisma.invoice.findMany).mockResolvedValue([{ id: 'own-invoice' }] as any);
 await listNotifications({ ...ctx, role: 'CLIENT' });
 expect(prisma.client.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', userId: 'user', status: 'ACTIVE' } }));
 expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', clientId: { in: ['linked-client'] }, status: { not: 'DRAFT' } } }));
 const allowed = (vi.mocked(prisma.activityLog.findMany).mock.calls[0][0]!.where!.AND as any[])[0].OR;
 expect(allowed.find((item: any) => item.entity === 'INVOICE')).toEqual({ entity: 'INVOICE', entityId: { in: ['own-invoice'] }, action: { in: ['INVOICE_SENT', 'INVOICE_RESENT', 'INVOICE_CANCELLED', 'INVOICE_STATUS_CHANGED'] } });
 expect(allowed.some((item: any) => ['CLIENT', 'INVITE', 'MEMBERSHIP', 'ORGANIZATION'].includes(item.entity))).toBe(false);
});
it('returns safe descriptions, correct deep links and deterministic paginated results', async () => {
 vi.mocked(prisma.activityLog.findMany).mockResolvedValue([{ id: 'event', action: 'TASK_UPDATED', entity: 'TASK', entityId: 'task', createdAt: new Date('2026-01-02'), user: { firstName: 'Alex', lastName: 'Morgan' } }] as any);
 vi.mocked(prisma.task.findMany).mockResolvedValue([{ id: 'task', projectId: 'project' }] as any);
 const feed = await listNotifications(ctx, 2, 10);
 expect(prisma.activityLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 10, skip: 10, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
 expect(feed.items[0]).toMatchObject({ title: 'Task updated', description: 'Alex Morgan updated a task.', href: '/tasks?projectId=project&taskId=task', isUnseen: true });
 expect(feed.items[0]).not.toHaveProperty('metadata');
 const scope = (vi.mocked(prisma.activityLog.findMany).mock.calls[0][0]!.where!.AND as any[])[0];
 expect(scope).not.toHaveProperty('userId');
 expect(scope.action.in).not.toContain('USER_LOGIN');
});
it('rejects removed memberships and stale roles', async () => {
 vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
 await expect(listNotifications(ctx)).rejects.toMatchObject({ statusCode: 403 });
 vi.mocked(prisma.membership.findUnique).mockResolvedValue({ role: 'MEMBER' } as any);
 await expect(listNotifications(ctx)).rejects.toMatchObject({ statusCode: 403 });
});
it('marks only this user and workspace through a cutoff without moving the cursor backwards or into the future', async () => {
 const through = '2026-01-02T00:00:00.000Z';
 await seeNotifications(ctx, through);
 expect(prisma.membership.updateMany).toHaveBeenCalledWith({ where: { userId: 'user', organizationId: 'org', OR: [{ notificationsSeenAt: null }, { notificationsSeenAt: { lt: new Date(through) } }] }, data: { notificationsSeenAt: new Date(through) } });
 await seeNotifications(ctx, '2099-01-01T00:00:00.000Z');
 const updated = vi.mocked(prisma.membership.updateMany).mock.calls[1][0]!.data.notificationsSeenAt as Date;
 expect(updated.getTime()).toBeLessThanOrEqual(Date.now());
});
it('records notification events without turning a completed action into an error if recording fails', async () => {
 vi.spyOn(console, 'warn').mockImplementation(() => {});
 vi.mocked(prisma.activityLog.createMany).mockRejectedValue(new Error('offline'));
 await expect(recordNotificationActivities(ctx, [{ action: 'TASK_CREATED', entity: 'TASK', entityId: 'task' }])).resolves.toBeUndefined();
 expect(prisma.activityLog.createMany).toHaveBeenCalledWith({ data: [{ action: 'TASK_CREATED', entity: 'TASK', entityId: 'task', userId: 'user', organizationId: 'org' }] });
});
describe('notification API validation', () => {
 const app = express(); app.use(express.json()); app.use('/notifications', notificationRoutes); app.use(errorHandler);
 const token = () => jwt.sign({ userId: 'user', sessionId: 'session' }, env.JWT_ACCESS_SECRET);
 it('requires authentication, membership and bounded pagination', async () => {
  expect((await request(app).get('/notifications')).status).toBe(401);
  vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
  expect((await request(app).get('/notifications').set('Authorization', `Bearer ${token()}`).set('X-Organization-Id', 'other-org')).status).toBe(403);
  vi.mocked(prisma.membership.findUnique).mockResolvedValue({ role: 'OWNER', organizationId: 'org', userId: 'user' } as any);
  expect((await request(app).get('/notifications?limit=100').set('Authorization', `Bearer ${token()}`).set('X-Organization-Id', 'org')).status).toBe(422);
  expect((await request(app).post('/notifications/seen').set('Authorization', `Bearer ${token()}`).set('X-Organization-Id', 'org').send({ through: 'invalid' })).status).toBe(422);
 });
});
