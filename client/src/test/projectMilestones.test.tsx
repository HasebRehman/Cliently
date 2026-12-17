import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ProjectMilestonesSection } from '../components/projects/ProjectMilestonesSection.js';
import { Project } from '../types/project.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', patch: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { patch: mocks.patch } }));
const project = { id: 'project', milestones: [
 { id: 'm1', title: 'Phase 1: Initial Discovery & Planning', budget: 200, deadline: '2026-12-19T00:00:00Z', status: 'PENDING' },
 { id: 'm2', title: 'Phase 2: Redesign the site', budget: 650, deadline: '2026-12-22T00:00:00Z', status: 'IN_PROGRESS' },
 { id: 'm3', title: 'Phase 3: AEO', budget: 300, deadline: '2026-12-24T00:00:00Z', status: 'COMPLETED', approvalStatus: 'APPROVED' },
 { id: 'm4', title: 'Phase 4: GEO', budget: 300, deadline: '2026-12-28T00:00:00Z', status: 'PENDING' },
 { id: 'm5', title: 'Phase 5: Testing', budget: 130, deadline: null, status: 'CANCELLED' },
] } as unknown as Project;
function mount(client = new QueryClient(), selectedProject = project) { return render(<QueryClientProvider client={client}><ProjectMilestonesSection project={selectedProject} /></QueryClientProvider>); }
afterEach(() => vi.restoreAllMocks());
beforeEach(() => { vi.clearAllMocks(); mocks.role = 'OWNER'; mocks.patch.mockResolvedValue({}); });
it('uses the shared dropdown in a portal and saves the chosen milestone status', async () => {
 const view = mount();
 expect(view.container.querySelector('select')).toBeNull();
 expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');
 expect(screen.getByText('No date set')).toBeInTheDocument();
 if (process.env.MILESTONE_PREVIEW) {
  mkdirSync('../tmp/milestones', { recursive: true });
  writeFileSync('../tmp/milestones/preview.html', `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="preview.css"></head><body style="margin:0;background:#f8fafc;padding:24px"><main style="max-width:1400px;margin:auto">${view.container.innerHTML}</main></body></html>`);
 }
 fireEvent.click(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' }));
 const menu = screen.getByRole('listbox'); expect(menu.parentElement).toBe(document.body);
 fireEvent.click(screen.getByRole('option', { name: 'In Progress' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/projects/project/milestones/m1', { status: 'IN_PROGRESS' }));
});
it('uses custom dropdowns in add and edit forms', () => {
 const view = mount();
 fireEvent.click(screen.getByRole('button', { name: 'Add Milestone' }));
 fireEvent.click(screen.getByRole('button', { name: 'Milestone status' }));
 expect(screen.getByRole('listbox').parentElement).toBe(document.body);
 fireEvent.click(screen.getByRole('option', { name: 'Completed' }));
 expect(screen.getByRole('button', { name: 'Milestone status' })).toHaveTextContent('Completed');
 fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
 fireEvent.click(screen.getAllByTitle('Edit milestone')[0]);
 expect(screen.getByRole('button', { name: 'Milestone status' })).toHaveTextContent('Pending');
 expect(view.container.querySelector('select')).toBeNull();
});
it('shows read-only status badges and hides management actions for members', () => {
 mocks.role = 'MEMBER'; mount();
 expect(screen.queryByRole('button', { name: /Status for/ })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Add Milestone' })).not.toBeInTheDocument();
 expect(screen.queryByTitle('Edit milestone')).not.toBeInTheDocument();
 expect(screen.queryByText('Total Milestone Value')).not.toBeInTheDocument();
});

it('shows a loader only on the changed milestone until saving and refresh both finish', async () => {
 let finishSave!: (value: unknown) => void;
 let finishRefresh!: () => void;
 mocks.patch.mockReturnValueOnce(new Promise(resolve => { finishSave = resolve; }));
 const client = new QueryClient();
 const refresh = new Promise<void>(resolve => { finishRefresh = resolve; });
 vi.spyOn(client, 'invalidateQueries').mockReturnValue(refresh);
 mount(client);
 fireEvent.click(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' }));
 fireEvent.click(screen.getByRole('option', { name: 'Completed' }));
 expect(await screen.findByRole('status', { name: 'Updating status for Phase 1: Initial Discovery & Planning' })).toBeInTheDocument();
 expect(screen.queryByRole('status', { name: 'Updating status for Phase 2: Redesign the site' })).not.toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' })).toBeDisabled();
 finishSave({});
 await waitFor(() => expect(client.invalidateQueries).toHaveBeenCalled());
 expect(screen.getByRole('status')).toBeInTheDocument();
 finishRefresh();
 await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
 expect(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' })).not.toBeDisabled();
});

it('clears the loader and reports an unsuccessful status change', async () => {
 mocks.patch.mockRejectedValueOnce(new Error('Update failed'));
 mount();
 fireEvent.click(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' }));
 fireEvent.click(screen.getByRole('option', { name: 'Completed' }));
 await waitFor(() => expect(mocks.error).toHaveBeenCalled());
 await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
 expect(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' })).toHaveTextContent('Pending');
 expect(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' })).not.toBeDisabled();
});

it('sizes the scroll region to three cards while keeping every milestone available', () => {
 vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
  const title = this.querySelector('h4')?.textContent;
  const index = project.milestones!.findIndex(milestone => milestone.title === title);
  const top = 100 + Math.max(index, 0) * 164;
  return { top, bottom: top + 150, height: 150, left: 0, right: 500, width: 500, x: 0, y: top, toJSON: () => ({}) };
 });
 mount();
 const list = screen.getByRole('region', { name: 'Project milestone list' });
 expect(list).toHaveStyle({ maxHeight: '486px' });
 expect(list).toHaveClass('overflow-y-auto');
 expect(list).toHaveAttribute('tabindex', '0');
 expect(list.children).toHaveLength(5);
 expect(screen.getByText('Phase 5: Testing')).toBeInTheDocument();
});
it('leaves short lists unconstrained and colors each milestone by its status', () => {
 mount(new QueryClient(), { ...project, milestones: project.milestones!.slice(0, 3) });
 const list = screen.getByRole('region', { name: 'Project milestone list' });
 expect(list.style.maxHeight).toBe('');
 expect(list).not.toHaveClass('overflow-y-auto');
 expect(list.children[0]).toHaveClass('bg-slate-50/60');
 expect(list.children[1]).toHaveClass('bg-blue-50/60');
 expect(list.children[2]).toHaveClass('bg-emerald-50/60');
});
it('uses the cancelled card color independently of approval status', () => {
 mount();
 const list = screen.getByRole('region', { name: 'Project milestone list' });
 expect(list.children[4]).toHaveClass('bg-rose-50/60');
});

it('locks the approved milestone status in the card and edit form', () => {
 mount();
 expect(screen.getByRole('button', { name: 'Status for Phase 3: AEO' })).toBeDisabled();
 expect(screen.getByRole('button', { name: 'Status for Phase 1: Initial Discovery & Planning' })).not.toBeDisabled();
 fireEvent.click(screen.getAllByTitle('Edit milestone')[2]);
 expect(screen.getByRole('button', { name: 'Milestone status' })).toBeDisabled();
 expect(screen.getByText('Approved milestone status is locked.')).toBeInTheDocument();
 expect(mocks.patch).not.toHaveBeenCalled();
});
