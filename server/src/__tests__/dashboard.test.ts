import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { getDashboard } from '../modules/organization/dashboard.service.js';
import { prisma } from '../lib/prisma.js';
vi.mock('../lib/prisma.js', () => ({ prisma: {
  organization: { findUniqueOrThrow: vi.fn() }, membership: { findFirst: vi.fn() },
  project: { findMany: vi.fn() }, task: { findMany: vi.fn() }, invoice: { findMany: vi.fn() },
} }));
const owner = { organizationId: 'org-one', userId: 'owner', role: 'OWNER' as const };
describe('Dashboard analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
    vi.mocked(prisma.organization.findUniqueOrThrow).mockResolvedValue({ currency: 'USD' } as any);
    vi.mocked(prisma.membership.findFirst).mockResolvedValue({ projectIds: ['assigned'] } as any);
    vi.mocked(prisma.project.findMany).mockResolvedValue([]);
    vi.mocked(prisma.task.findMany).mockResolvedValue([]);
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());
  it('scopes member projects and multi-assignee tasks, without querying or returning financial data', async () => {
    const result = await getDashboard({ ...owner, userId: 'member', role: 'MEMBER' });
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', id: { in: ['assigned'] } } }));
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one', OR: [{ assigneeId: 'member' }, { assigneeIds: { has: 'member' } }] } }));
    expect(prisma.invoice.findMany).not.toHaveBeenCalled();
    expect(result.financials).toBeNull(); expect(result.billing).toBeNull(); expect(result.recentInvoices).toEqual([]);
  });
  it('computes real task progress and deadlines, treating DONE and COMPLETED as complete', async () => {
    vi.mocked(prisma.project.findMany).mockResolvedValue([{ id: 'p', name: 'Project', status: 'ACTIVE' }] as any);
    vi.mocked(prisma.task.findMany).mockResolvedValue([
      { id: 'a', projectId: 'p', status: 'DONE', createdAt: new Date('2026-01-15'), dueDate: new Date('2026-01-01') },
      { id: 'b', projectId: 'p', status: 'COMPLETED', createdAt: new Date('2026-01-15'), dueDate: null },
      { id: 'c', projectId: 'p', status: 'TODO', createdAt: new Date('2026-01-15'), dueDate: new Date('2026-01-14') },
    ] as any);
    const result = await getDashboard(owner);
    expect(result.totalTasks).toBe(3); expect(result.completedTasks).toBe(2); expect(result.overdueTasks).toBe(1);
    expect(result.projects[0]).toMatchObject({ taskCount: 3, doneCount: 2 });
    expect(result.upcomingTasks.map(t => t.id)).toEqual(['c']);
    expect(result.activity.at(-1)?.tasks).toBe(3);
  });
  it('groups billing across year boundaries and includes drafts but excludes cancellations and other currencies from totals', async () => {
    const invoice = { currency: 'USD', issueDate: new Date('2025-12-20'), paidAt: null, client: { name: 'Client' } };
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([
      { ...invoice, status: 'PAID', total: 100, paidAt: new Date('2026-01-03') },
      { ...invoice, status: 'SENT', total: 75 }, { ...invoice, status: 'DRAFT', total: 900 },
      { ...invoice, status: 'CANCELLED', total: 900 }, { ...invoice, status: 'PAID', total: 500, currency: 'EUR' },
    ] as any);
    const result = await getDashboard(owner);
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-one' } }));
    expect(result.financials).toEqual({ paid: 100, outstanding: 975 });
    expect(result.billing?.at(-2)).toMatchObject({ invoiced: 1075, paid: 0 });
    expect(result.billing?.at(-1)).toMatchObject({ invoiced: 0, paid: 100 });
  });
  it('includes partial payments, deducts them from outstanding, and does not count full payments twice', async () => {
    const base = { currency: 'USD', issueDate: new Date('2026-01-01'), paidAt: new Date('2026-01-05'), client: { name: 'Client' } };
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([
      { ...base, status: 'SENT', total: 1199.98, payments: [{ amount: 200, paidAt: new Date('2026-01-05') }] },
      { ...base, status: 'PAID', total: 100, payments: [{ amount: 100, paidAt: new Date('2026-01-05') }] },
      { ...base, status: 'OVERDUE', total: 50, payments: [{ amount: 60, paidAt: new Date('2026-01-05') }] },
      { ...base, status: 'DRAFT', total: 500, payments: [] },
    ] as any);
    const result = await getDashboard(owner);
    expect(result.financials).toEqual({ paid: 360, outstanding: 1499.98 });
    expect(result.billing?.at(-1)?.paid).toBe(360);
  });
  it('recalculates totals from saved invoice values after edits and deletions', async () => {
    const invoice = { id: 'invoice', currency: 'USD', status: 'DRAFT', total: 100, issueDate: new Date('2026-01-01'), payments: [], client: { name: 'Client' } };
    vi.mocked(prisma.invoice.findMany).mockResolvedValueOnce([invoice] as any);
    expect((await getDashboard(owner)).financials?.outstanding).toBe(100);
    vi.mocked(prisma.invoice.findMany).mockResolvedValueOnce([{ ...invoice, total: 250.55 }] as any);
    const edited = await getDashboard(owner);
    expect(edited.financials?.outstanding).toBe(250.55);
    expect(edited.billing?.at(-1)?.invoiced).toBe(250.55);
    vi.mocked(prisma.invoice.findMany).mockResolvedValueOnce([]);
    const deleted = await getDashboard(owner);
    expect(deleted.financials?.outstanding).toBe(0);
    expect(deleted.billing?.at(-1)?.invoiced).toBe(0);
  });
  it('returns honest empty charts for a new workspace', async () => {
    const result = await getDashboard(owner);
    expect(result.totalTasks).toBe(0); expect(result.billing).toHaveLength(6); expect(result.activity).toHaveLength(14);
    expect(result.taskStatus.every(s => s.value === 0)).toBe(true);
  });
});
