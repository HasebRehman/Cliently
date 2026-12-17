import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn(), projects: vi.fn() }));
vi.mock('../lib/prisma.js', () => ({ prisma: { membership: { findUnique: mocks.findUnique, findMany: mocks.findMany }, project: { findMany: mocks.projects } } }));
vi.mock('../lib/ws.js', () => ({ realtimeChat: {} }));
vi.mock('../lib/realtime.js', () => ({ broadcastSessionRevoked: vi.fn() }));
import { memberService } from '../modules/members/member.service.js';
const ctx = { organizationId: 'org', userId: 'me', role: 'MEMBER' as const };
const owner = { id: 'owner', userId: 'owner', role: 'OWNER', projectId: null, projectIds: [], user: { firstName: 'Owner' } };
beforeEach(() => {
 vi.clearAllMocks();
 mocks.projects.mockImplementation(async ({ where }: any) => where.id.in.map((id: string) => ({ id, name: id })));
});
describe('Member team visibility', () => {
 it('scopes the roster to owners, self, and members sharing either current or legacy project assignments', async () => {
  mocks.findUnique.mockResolvedValue({ projectId: 'legacy', projectIds: ['shared'] });
  mocks.findMany.mockResolvedValue([owner, { id: 'teammate', role: 'MEMBER', projectId: 'private-project', projectIds: ['shared', 'private-project'], project: { id: 'private-project', name: 'Private' }, user: {} }]);
  const result = await memberService.listMembers(ctx);
  expect(mocks.findUnique).toHaveBeenCalledWith({ where: { userId_organizationId: { userId: 'me', organizationId: 'org' } } });
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', OR: [
   { role: 'OWNER' }, { userId: 'me' }, { role: 'MEMBER', OR: [{ projectId: { in: ['shared', 'legacy'] } }, { projectIds: { hasSome: ['shared', 'legacy'] } }] },
  ] } }));
  expect(result.map(member => member.id)).toEqual(['owner', 'teammate']);
  expect(result[1].projectIds).toEqual(['shared']);
  expect(result[1].projectId).toBe('shared'); expect(result[1].project?.id).toBe('shared');
  expect(mocks.projects).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', id: { in: ['shared'] } } }));
 });
 it('keeps owners and self visible when the member has no projects', async () => {
  mocks.findUnique.mockResolvedValue({ projectId: null, projectIds: [] });
  mocks.findMany.mockResolvedValue([owner, { id: 'self', userId: 'me', role: 'MEMBER', projectIds: [], user: {} }]);
  const result = await memberService.listMembers(ctx);
  expect(result.map(member => member.id)).toEqual(['owner', 'self']);
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ OR: [
   { role: 'OWNER' }, { userId: 'me' }, { role: 'MEMBER', OR: [{ projectId: { in: [] } }, { projectIds: { hasSome: [] } }] },
  ] }) }));
  expect(mocks.projects).not.toHaveBeenCalled();
 });
 it('keeps the owner full workspace view unchanged', async () => {
  mocks.findMany.mockResolvedValue([owner, { id: 'other', role: 'MEMBER', projectId: 'other-project', projectIds: ['other-project'], user: {} }]);
  const result = await memberService.listMembers({ ...ctx, role: 'OWNER' });
  expect(mocks.findUnique).not.toHaveBeenCalled();
  expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org' } }));
  expect(result[1].projectIds).toEqual(['other-project']);
 });
 it('fails closed if the requesting member no longer belongs to the workspace', async () => {
  mocks.findUnique.mockResolvedValue(null);
  await expect(memberService.listMembers(ctx)).rejects.toMatchObject({ statusCode: 403 });
  expect(mocks.findMany).not.toHaveBeenCalled();
 });
});
