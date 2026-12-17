import { describe, it, expect, vi } from 'vitest';
import { clearProjectParticipation } from '../modules/members/projectRemoval.js';
import { Prisma } from '@prisma/client';

describe('Project participation cleanup', () => {
 it('scopes task, meeting and chat cleanup to the removed projects and tenant', async () => {
  const tx = { $executeRaw: vi.fn().mockResolvedValue(2), meetingAttendee: { deleteMany: vi.fn() }, chatRoom: { findMany: vi.fn().mockResolvedValue([{ id: 'room' }]) }, chatParticipant: { deleteMany: vi.fn() } };
  expect(await clearProjectParticipation(tx as unknown as Prisma.TransactionClient, 'org', 'removed-user', ['removed-project'])).toEqual(['room']);
  const [template, ...values] = tx.$executeRaw.mock.calls[0];
  expect(template.join('')).toContain('array_remove');
  expect(template.join('')).toContain('"organizationId"');
  expect(values).toContain('org'); expect(values).toContain('removed-user');
  expect(tx.meetingAttendee.deleteMany).toHaveBeenCalledWith({ where: { userId: 'removed-user', meeting: { companyId: 'org', projectId: { in: ['removed-project'] } } } });
  expect(tx.chatParticipant.deleteMany).toHaveBeenCalledWith({ where: { userId: 'removed-user', room: { organizationId: 'org', projectId: { in: ['removed-project'] } } } });
 });
 it('leaves participation alone when no projects are removed', async () => {
  expect(await clearProjectParticipation({} as Prisma.TransactionClient, 'org', 'user', [])).toEqual([]);
 });
 it('propagates cleanup errors so the enclosing membership transaction rolls back', async () => {
  const tx = { $executeRaw: vi.fn().mockRejectedValue(new Error('database failure')) };
  await expect(clearProjectParticipation(tx as unknown as Prisma.TransactionClient, 'org', 'user', ['project'])).rejects.toThrow('database failure');
 });
});
