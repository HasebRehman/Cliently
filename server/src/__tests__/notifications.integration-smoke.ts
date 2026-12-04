// Run explicitly inside the local API container: npx tsx src/__tests__/notifications.integration-smoke.ts
// Uses a dedicated _test database and removes only the fixtures it creates.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = '/cliently_notifications_test';
  assert.ok(url.pathname.endsWith('_test'));
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'test';
  execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate'], { env: process.env, stdio: 'pipe' });
  const { prisma } = await import('../lib/prisma.js');
  const { listNotifications, seeNotifications } = await import('../modules/notifications/notification.service.js');
  const userIds = Array.from({ length: 4 }, () => randomUUID());
  const [owner, member, client, other] = userIds;
  const orgIds = [randomUUID(), randomUUID()];
  const [org, otherOrg] = orgIds;
  const now = new Date();
  const createdAt = new Date(now.getTime() - 60000);
  try {
    await prisma.user.createMany({ data: userIds.map((id, i) => ({ id, email: `${id}@example.invalid`, firstName: ['Owner', 'Member', 'Client', 'Other'][i], lastName: 'Fixture', passwordHash: 'fixture-not-a-login' })) });
    await prisma.organization.createMany({ data: orgIds.map(id => ({ id, slug: `notifications-${id}`, name: 'Notification fixture' })) });
    await prisma.membership.createMany({ data: [{ organizationId: org, userId: owner, role: 'OWNER' }, { organizationId: org, userId: member, role: 'MEMBER' }, { organizationId: org, userId: client, role: 'CLIENT' }, { organizationId: org, userId: other, role: 'CLIENT' }, { organizationId: otherOrg, userId: member, role: 'MEMBER' }] });
    const c1 = await prisma.client.create({ data: { organizationId: org, userId: client, name: 'Own client' } });
    const c2 = await prisma.client.create({ data: { organizationId: org, userId: other, name: 'Other client' } });
    const p1 = await prisma.project.create({ data: { organizationId: org, clientId: c1.id, name: 'Allowed project' } });
    const p2 = await prisma.project.create({ data: { organizationId: org, clientId: c2.id, name: 'Private project' } });
    await prisma.membership.update({ where: { userId_organizationId: { userId: member, organizationId: org } }, data: { projectIds: [p1.id] } });
    const task1 = await prisma.task.create({ data: { organizationId: org, projectId: p1.id, title: 'Assigned task', createdById: owner, assigneeIds: [member], assigneeId: member } });
    const task2 = await prisma.task.create({ data: { organizationId: org, projectId: p1.id, title: 'Someone else task', createdById: owner, assigneeIds: [other], assigneeId: other } });
    const invoice1 = await prisma.invoice.create({ data: { organizationId: org, clientId: c1.id, number: 'SENT-1', status: 'SENT', dueDate: now } });
    const invoice2 = await prisma.invoice.create({ data: { organizationId: org, clientId: c2.id, number: 'SENT-2', status: 'SENT', dueDate: now } });
    const draft = await prisma.invoice.create({ data: { organizationId: org, clientId: c1.id, number: 'DRAFT-1', status: 'DRAFT', dueDate: now } });
    const room1 = await prisma.chatRoom.create({ data: { organizationId: org, type: 'GROUP', name: 'Allowed room', createdById: owner, participants: { create: [owner, member, client].map(userId => ({ userId })) } } });
    const room2 = await prisma.chatRoom.create({ data: { organizationId: org, type: 'GROUP', name: 'Private room', createdById: other, participants: { create: [{ userId: other }] } } });
    const meeting1 = await prisma.meeting.create({ data: { companyId: org, projectId: p1.id, title: 'Allowed meeting', roomName: randomUUID(), createdById: owner, attendees: { create: [member, client].map(userId => ({ userId, email: `${userId}@example.invalid` })) } } });
    const meeting2 = await prisma.meeting.create({ data: { companyId: org, projectId: p2.id, title: 'Private meeting', roomName: randomUUID(), createdById: owner, attendees: { create: [{ userId: other, email: `${other}@example.invalid` }] } } });
    const add = (action: string, entity: string, entityId: string, userId = owner, organizationId = org) => ({ action, entity, entityId, userId, organizationId, createdAt });
    const publicLogs = Array.from({ length: 15 }, () => add('PROJECT_UPDATED', 'PROJECT', p1.id));
    const rows = [
      ...publicLogs, add('PROJECT_UPDATED', 'PROJECT', p2.id),
      add('TASK_CREATED', 'TASK', task1.id), add('TASK_CREATED', 'TASK', task2.id),
      add('INVOICE_CREATED', 'INVOICE', invoice1.id), add('INVOICE_SENT', 'INVOICE', invoice1.id), add('INVOICE_SENT', 'INVOICE', invoice2.id), add('INVOICE_SENT', 'INVOICE', draft.id),
      add('MEETING_SCHEDULED', 'MEETING', meeting1.id), add('MEETING_SCHEDULED', 'MEETING', meeting2.id),
      add('MESSAGE_SENT', 'CHAT_ROOM', room1.id), add('MESSAGE_SENT', 'CHAT_ROOM', room2.id, other),
      add('USER_LOGIN', 'USER', member, member), add('TASK_UPDATED', 'TASK', task1.id, member),
      add('PROJECT_CREATED', 'PROJECT', p2.id, other, otherOrg),
    ];
    await prisma.activityLog.createMany({ data: rows.map(row => ({ ...row, metadata: { privateBudget: 'must-never-be-returned' } })) });
    const memberCtx = { userId: member, organizationId: org, role: 'MEMBER' as const };
    const clientCtx = { userId: client, organizationId: org, role: 'CLIENT' as const };
    const { createApp } = await import('../app.js');
    const request = (await import('supertest')).default;
    const jwt = (await import('jsonwebtoken')).default;
    const { env } = await import('../config/env.js');
    const session = await prisma.refreshToken.create({ data: { userId: member, family: randomUUID(), tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) } });
    const token = jwt.sign({ userId: member, sessionId: session.id }, env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
    const app = createApp();
    const response = await request(app).get('/api/v1/notifications?limit=10').set('Authorization', `Bearer ${token}`).set('X-Organization-Id', org);
    assert.equal(response.status, 200);
    assert.equal(response.body.data.items.length, 10);
    assert.ok(response.body.data.items.every((item: { category: string }) => item.category !== 'INVOICE'));
    assert.equal((await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${token}`).set('X-Organization-Id', randomUUID())).status, 403);
    const ownerSession = await prisma.refreshToken.create({ data: { userId: owner, family: randomUUID(), tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) } });
    const ownerToken = jwt.sign({ userId: owner, sessionId: ownerSession.id }, env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
    const created = await request(app).post('/api/v1/tasks').set('Authorization', `Bearer ${ownerToken}`).set('X-Organization-Id', org).send({ projectId: p1.id, title: 'API assigned task', assigneeIds: [member] });
    assert.equal(created.status, 201);
    assert.ok(await prisma.activityLog.findFirst({ where: { organizationId: org, action: 'TASK_CREATED', entityId: created.body.data.id } }));
    const memberFeed = await listNotifications(memberCtx, 1, 10);
    assert.equal(memberFeed.items.length, 10);
    assert.equal(memberFeed.unseenCount, 20); // 15 project + task created/updated + API-created task + attended meeting + conversation
    const memberAll = await listNotifications(memberCtx, 1, 50);
    assert.ok(memberAll.items.every(item => item.category !== 'INVOICE'));
    assert.ok(!JSON.stringify(memberAll).includes('must-never-be-returned'));
    assert.ok(memberAll.items.every(item => !item.href.includes(task2.id) && !item.href.includes(p2.id)));
    const clientFeed = await listNotifications(clientCtx, 1, 50);
    assert.equal(clientFeed.items.filter(item => item.category === 'INVOICE').length, 1);
    assert.ok(clientFeed.items.some(item => item.href === `/invoices/${invoice1.id}`));
    assert.ok(!clientFeed.items.some(item => item.href.includes(invoice2.id) || item.href.includes(draft.id)));
    assert.ok(clientFeed.items.filter(item => item.category === 'TASK').every(item => item.href === `/projects/${p1.id}`));
    const ownerFeed = await listNotifications({ userId: owner, organizationId: org, role: 'OWNER' }, 1, 50);
    assert.ok(ownerFeed.items.some(item => item.category === 'TASK'));
    assert.ok(ownerFeed.items.every(item => !item.href.includes(room2.id))); // private room is not shared with owner
    assert.ok(ownerFeed.items.some(item => item.href.includes(room1.id)));
    await seeNotifications(memberCtx, memberFeed.seenThrough);
    assert.equal((await listNotifications(memberCtx)).unseenCount, 0);
    const untouched = await prisma.membership.findUniqueOrThrow({ where: { userId_organizationId: { userId: member, organizationId: otherOrg } } });
    assert.equal(untouched.notificationsSeenAt, null);
    assert.ok((await listNotifications(clientCtx)).unseenCount > 0);
    await new Promise(resolve => setTimeout(resolve, 10));
    await prisma.activityLog.create({ data: { ...add('PROJECT_UPDATED', 'PROJECT', p1.id), createdAt: new Date(new Date(memberFeed.seenThrough).getTime() + 1) } });
    assert.equal((await listNotifications(memberCtx)).unseenCount, 1);
    await seeNotifications(memberCtx, new Date(createdAt).toISOString());
    assert.equal((await listNotifications(memberCtx)).unseenCount, 1); // late older requests cannot move the cursor backwards
    await prisma.membership.update({ where: { userId_organizationId: { userId: member, organizationId: org } }, data: { projectIds: [] } });
    const revoked = await listNotifications(memberCtx, 1, 50);
    assert.ok(revoked.items.every(item => item.category !== 'PROJECT'));
    console.log('Notification integration checks passed: role and tenant isolation, private chats, pagination, sanitized payloads, persisted seen state, new arrivals, and revoked access.');
  } finally {
    await prisma.invoice.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
