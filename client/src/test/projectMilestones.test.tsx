import { beforeEach, expect, it, vi } from 'vitest';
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
 { id: 'm5', title: 'Phase 5: Testing', budget: 130, deadline: null, status: 'PENDING' },
] } as unknown as Project;
function mount() { return render(<QueryClientProvider client={new QueryClient()}><ProjectMilestonesSection project={project} /></QueryClientProvider>); }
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
