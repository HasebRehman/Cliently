import { beforeEach, describe, it, expect, vi } from 'vitest';
import { getClientDashboard } from '../modules/organization/client-dashboard.service.js';
import { prisma } from '../lib/prisma.js';
vi.mock('../lib/prisma.js', () => ({ prisma: {
  organization: { findUniqueOrThrow: vi.fn() }, client: { findMany: vi.fn() },
  project: { findMany: vi.fn() }, invoice: { findMany: vi.fn() }, meeting: { findMany: vi.fn() },
} }));
const ctx = { organizationId: 'org-one', userId: 'client-user', role: 'CLIENT' as const };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(prisma.organization.findUniqueOrThrow).mockResolvedValue({ currency: 'USD' } as any);
  vi.mocked(prisma.client.findMany).mockResolvedValue([{ id: 'client-record' }] as any);
  vi.mocked(prisma.project.findMany).mockResolvedValue([]);
  vi.mocked(prisma.invoice.findMany).mockResolvedValue([]);
  vi.mocked(prisma.meeting.findMany).mockResolvedValue([]);
});
describe('Client dashboard isolation and summaries', () => {
  it('limits projects and invoices to the linked client in the active organization and hides drafts', async () => {
    await getClientDashboard(ctx);
    expect(prisma.client.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', userId: 'client-user' } }));
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', clientId: { in: ['client-record'] } } }));
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', clientId: { in: ['client-record'] }, status: { not: 'DRAFT' } } }));
    expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ companyId: 'org-one', attendees: { some: { OR: [{ userId: 'client-user' }, { clientId: { in: ['client-record'] } }] } } }) }));
  });
  it('does not broaden access when no linked client record exists', async () => {
    vi.mocked(prisma.client.findMany).mockResolvedValue([]);
    const result = await getClientDashboard(ctx);
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', clientId: { in: [] } } }));
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ clientId: { in: [] } }) }));
    expect(result.outstanding).toBe(0); expect(result.projects).toEqual([]);
  });
  it('computes client-only balances, progress and pending reviews without exposing task details', async () => {
    vi.mocked(prisma.project.findMany).mockResolvedValue([{ id: 'project', name: 'Website', status: 'ACTIVE', deadline: null,
      tasks: [{ status: 'DONE' }, { status: 'COMPLETED' }, { status: 'TODO' }],
      milestones: [{ id: 'review', title: 'Design', status: 'COMPLETED', approvalStatus: 'PENDING' }, { id: 'approved', title: 'Setup', status: 'COMPLETED', approvalStatus: 'APPROVED' }] }] as any);
    const invoice = { id: 'invoice', number: 'INV-1', currency: 'USD', total: 100, status: 'SENT', dueDate: new Date(), payments: [{ amount: 25 }] };
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([invoice, { ...invoice, id: 'paid', status: 'PAID', total: 50, payments: [] }] as any);
    const result = await getClientDashboard(ctx);
    expect(result.outstanding).toBe(75); expect(result.paid).toBe(75);
    expect(result.pendingReviews).toBe(1); expect(result.reviews.map(r => r.id)).toEqual(['review']);
    expect(result.projects[0]).toMatchObject({ taskCount: 3, doneCount: 2, reviewCount: 1 });
    expect(result.projects[0]).not.toHaveProperty('tasks');
  });
});
