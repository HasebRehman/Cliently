import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProjectDetailPage } from '../pages/projects/ProjectDetailPage.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', get: vi.fn(), patch: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get, patch: mocks.patch } }));
vi.mock('../pages/projects/ProjectFormModal.js', () => ({ ProjectFormModal: () => null }));
vi.mock('../components/projects/ProjectFilesSection.js', () => ({ ProjectFilesSection: () => null }));
vi.mock('../components/projects/ProjectTeamSection.js', () => ({ ProjectTeamSection: () => null }));
vi.mock('../components/projects/ProjectTasksSection.js', () => ({ ProjectTasksSection: () => null }));
vi.mock('../components/projects/ProjectMeetingsSection.js', () => ({ ProjectMeetingsSection: () => null }));
vi.mock('../components/projects/ProjectMilestonesSection.js', () => ({ ProjectMilestonesSection: () => null }));
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/projects/p']}><Routes><Route path="/projects/:id" element={<ProjectDetailPage />} /></Routes></MemoryRouter></QueryClientProvider>); }
beforeEach(() => {
 cleanup(); vi.clearAllMocks(); mocks.role = 'OWNER';
 vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
 mocks.patch.mockResolvedValue({});
 mocks.get.mockImplementation(async (url: string) => url.startsWith('/projects/') ? { id: 'p', name: 'Website project', status: 'ACTIVE', budget: 0, billingType: 'ONE_TIME', deadline: '2026-12-30', createdAt: '2026-01-01', client: { id: 'c', name: 'Jane' } } : { data: [] });
});
it('keeps the custom status selector functional and displays a zero budget accurately', async () => {
 mount(); await screen.findByRole('heading', { name: 'Website project' });
 expect(screen.getByText('$0.00')).toBeInTheDocument();
 expect(screen.getByRole('link', { name: 'Jane' })).toHaveAttribute('href', '/clients/c');
 fireEvent.click(screen.getByRole('button', { name: 'Project status' }));
 fireEvent.click(screen.getByRole('option', { name: 'On hold' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/projects/p', { status: 'ON_HOLD' }));
});
it('keeps budget, invoices and owner controls hidden for members', async () => {
 mocks.role = 'MEMBER'; mount(); await screen.findByRole('heading', { name: 'Website project' });
 expect(screen.queryByText('Project Budget')).not.toBeInTheDocument();
 expect(screen.queryByText('Project Model')).not.toBeInTheDocument();
 expect(screen.queryByText('Invoices Billed to this Project')).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Project status' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
 expect(mocks.get).not.toHaveBeenCalledWith(expect.stringContaining('/invoices'));
});
