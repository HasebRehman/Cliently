import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ project: vi.fn(), milestone: vi.fn(), milestones: vi.fn(), update: vi.fn(), projectUpdate: vi.fn(), log: vi.fn() }));
vi.mock('../lib/prisma.js', () => {
 const tx = { milestone: { findFirst: mocks.milestone, findMany: mocks.milestones, update: mocks.update }, project: { findFirst: mocks.project, update: mocks.projectUpdate }, activityLog: { create: mocks.log } };
 return { prisma: { ...tx, $transaction: async (fn: any) => fn(tx) } };
});
vi.mock('../lib/email.js', () => ({ sendMilestoneCompletedEmail: vi.fn(), sendMilestoneApprovedEmail: vi.fn(), sendMilestoneRevisionEmail: vi.fn() }));
import { projectService } from '../modules/projects/project.service.js';
const ctx = { organizationId: 'org', userId: 'owner', role: 'OWNER' as const };
beforeEach(() => {
 vi.clearAllMocks(); mocks.project.mockResolvedValue({ id: 'project', billingType: 'MILESTONE_BASED', client: {} });
 const milestone = { id: 'milestone', status: 'COMPLETED', approvalStatus: 'APPROVED', title: 'Phase', budget: 200 };
 mocks.milestone.mockResolvedValue(milestone); mocks.milestones.mockResolvedValue([milestone]); mocks.update.mockResolvedValue(milestone);
 mocks.projectUpdate.mockResolvedValue({ id: 'project', budget: 200 });
});
it.each(['PENDING', 'IN_PROGRESS', 'CANCELLED'] as const)('rejects direct changes from approved to %s', async status => {
 await expect(projectService.updateMilestone(ctx, 'project', 'milestone', { status })).rejects.toMatchObject({ code: 'MILESTONE_APPROVED_LOCKED', statusCode: 409 });
 expect(mocks.update).not.toHaveBeenCalled();
});
it('allows editing details while retaining the approved status', async () => {
 await projectService.updateMilestone(ctx, 'project', 'milestone', { title: 'New title', status: 'COMPLETED' });
 expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ title: 'New title', status: 'COMPLETED' }) }));
});
it('blocks bypassing the status lock through project edits', async () => {
 await expect(projectService.updateProject(ctx, 'project', { milestones: [{ id: 'milestone', title: 'Phase', status: 'PENDING' }] })).rejects.toMatchObject({ code: 'MILESTONE_APPROVED_LOCKED' });
 expect(mocks.update).not.toHaveBeenCalled();
});
it('blocks reopening an approved milestone through a revision request', async () => {
 await expect(projectService.requestMilestoneRevision(ctx, 'project', 'milestone', { revisionNotes: 'Reopen' })).rejects.toMatchObject({ code: 'MILESTONE_APPROVED_LOCKED' });
 expect(mocks.update).not.toHaveBeenCalled();
});
