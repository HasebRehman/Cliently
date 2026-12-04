import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientService } from '../modules/clients/client.service.js';
import { prisma } from '../lib/prisma.js';
vi.mock('../utils/planLimits.js', () => ({ enforcePlanLimit: vi.fn() }));
vi.mock('../lib/realtime.js', () => ({ broadcastSessionRevoked: vi.fn() }));
vi.mock('../lib/prisma.js', () => {
 const db = { client: { findFirst: vi.fn(), update: vi.fn() }, organization: { update: vi.fn() }, membership: { upsert: vi.fn(), deleteMany: vi.fn(), count: vi.fn() }, refreshToken: { deleteMany: vi.fn() }, user: { delete: vi.fn() }, invite: { deleteMany: vi.fn() }, activityLog: { create: vi.fn() }, $transaction: vi.fn() };
 db.$transaction.mockImplementation(async fn => fn(db));
 return { prisma: db };
});
const ctx = { organizationId: 'org', userId: 'owner', role: 'OWNER' as const };
beforeEach(() => { vi.clearAllMocks(); vi.mocked(prisma.client.update).mockResolvedValue({ id: 'client', userId: 'user' } as any); });
describe('Reversible client archiving', () => {
 it('archives and revokes access without deleting the login account or password', async () => {
  vi.mocked(prisma.client.findFirst).mockResolvedValue({ id: 'client', userId: 'user', email: 'client@example.com', status: 'ACTIVE' } as any);
  const result = await clientService.deleteClient(ctx, 'client');
  expect(result.action).toBe('ARCHIVED');
  expect(prisma.user.delete).not.toHaveBeenCalled();
  expect(prisma.membership.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user', organizationId: 'org', role: 'CLIENT' } });
  expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user' } });
 });
 it('restores client membership on activation and leaves revoked sessions revoked', async () => {
  vi.mocked(prisma.client.findFirst).mockResolvedValue({ id: 'client', userId: 'user', status: 'ARCHIVED' } as any);
  await clientService.updateClient(ctx, 'client', { status: 'ACTIVE' });
  expect(prisma.membership.upsert).toHaveBeenCalledWith({ where: { userId_organizationId: { userId: 'user', organizationId: 'org' } }, create: { userId: 'user', organizationId: 'org', role: 'CLIENT' }, update: {} });
  expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  expect(prisma.user.delete).not.toHaveBeenCalled();
 });
 it('can repair membership when the client is already marked active', async () => {
  vi.mocked(prisma.client.findFirst).mockResolvedValue({ id: 'client', userId: 'user', status: 'ACTIVE' } as any);
  await clientService.updateClient(ctx, 'client', { status: 'ACTIVE' });
  expect(prisma.membership.upsert).toHaveBeenCalled();
 });
 it('does not create an account or grant membership to an unlinked email', async () => {
  vi.mocked(prisma.client.findFirst).mockResolvedValue({ id: 'client', userId: null, status: 'ARCHIVED' } as any);
  await clientService.updateClient(ctx, 'client', { status: 'ACTIVE' });
  expect(prisma.membership.upsert).not.toHaveBeenCalled();
 });
 it('also revokes access when archived through the edit form', async () => {
  vi.mocked(prisma.client.findFirst).mockResolvedValue({ id: 'client', userId: 'user', status: 'ACTIVE' } as any);
  await clientService.updateClient(ctx, 'client', { status: 'ARCHIVED' });
  expect(prisma.membership.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user', organizationId: 'org', role: 'CLIENT' } });
  expect(prisma.refreshToken.deleteMany).toHaveBeenCalled();
  expect(prisma.user.delete).not.toHaveBeenCalled();
 });
});
