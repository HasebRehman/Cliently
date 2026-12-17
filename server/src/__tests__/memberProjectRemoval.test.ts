import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ find: vi.fn(), current: vi.fn(), update: vi.fn(), project: vi.fn(), cleanup: vi.fn(), log: vi.fn(), broadcast: vi.fn(), evict: vi.fn() }));
vi.mock('../lib/prisma.js', () => { const tx = { membership: { findUnique: mocks.find, findUniqueOrThrow: mocks.current, update: mocks.update }, activityLog: { create: mocks.log } }; return { prisma: { ...tx, project: { findMany: mocks.project }, $transaction: async (fn: any) => fn(tx) } }; });
vi.mock('../modules/members/projectRemoval.js', () => ({ clearProjectParticipation: mocks.cleanup }));
vi.mock('../lib/ws.js', () => ({ realtimeChat: { broadcastToUser: mocks.broadcast, removeUserFromRoom: mocks.evict } }));
vi.mock('../lib/realtime.js', () => ({ broadcastSessionRevoked: vi.fn() }));
import { memberService } from '../modules/members/member.service.js';
const ctx = { userId: 'owner', organizationId: 'org', role: 'OWNER' as const };
beforeEach(() => {
 vi.clearAllMocks(); const member = { id: 'member', organizationId: 'org', userId: 'user', role: 'MEMBER', projectId: 'removed', projectIds: ['removed', 'keep'] };
 mocks.find.mockResolvedValue(member); mocks.current.mockResolvedValue(member);
 mocks.project.mockResolvedValue([{ id: 'keep' }]); mocks.cleanup.mockResolvedValue(['room']);
 mocks.update.mockResolvedValue({ ...member, projectId: 'keep', projectIds: ['keep'] });
});
it('cleans only removed projects inside the membership transaction and refreshes the user after success', async () => {
 await memberService.updateMember(ctx, 'member', { projectIds: ['keep'] });
 expect(mocks.cleanup).toHaveBeenCalledWith(expect.anything(), 'org', 'user', ['removed']);
 expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { projectId: 'keep', projectIds: ['keep'] } }));
 expect(mocks.evict).toHaveBeenCalledWith('user', 'room');
 expect(mocks.broadcast).toHaveBeenCalledWith('user', expect.objectContaining({ type: 'PROJECT_ACCESS_CHANGED', projectIds: ['removed'] }));
});
it('does not save assignment changes or publish events if cleanup fails', async () => {
 mocks.cleanup.mockRejectedValueOnce(new Error('cleanup failed'));
 await expect(memberService.updateMember(ctx, 'member', { projectIds: ['keep'] })).rejects.toThrow('cleanup failed');
 expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.broadcast).not.toHaveBeenCalled();
});
