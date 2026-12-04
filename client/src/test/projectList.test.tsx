import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProjectListPage } from '../pages/projects/ProjectListPage.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', get: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get } }));
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><ProjectListPage /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.role = 'OWNER'; mocks.get.mockResolvedValue({ data: [{ id: 'p', name: 'Website', description: 'Build a website', status: 'ACTIVE', budget: 0, billingType: 'ONE_TIME', deadline: '2026-12-30', client: { id: 'c', name: 'Jane' } }], pagination: { total: 1, totalPages: 1 } }); });
it('preserves project/client links, accurate zero budgets and delete confirmation for owners', async () => {
 mount();
 expect(await screen.findByRole('link', { name: 'Website' })).toHaveAttribute('href', '/projects/p');
 expect(screen.getByRole('link', { name: 'Jane' })).toHaveAttribute('href', '/clients/c');
 expect(screen.getByText('$0.00')).toBeInTheDocument();
 expect(screen.getByRole('columnheader', { name: 'Billing Type' })).toBeInTheDocument();
 expect(screen.getByRole('columnheader', { name: 'Budget' })).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));
 expect(screen.getByRole('dialog')).toHaveTextContent('Delete Project?');
});
it('keeps edit/delete/create controls hidden from members', async () => {
 mocks.role = 'MEMBER'; mount();
 await screen.findByRole('link', { name: 'Website' });
 expect(screen.queryByRole('columnheader', { name: 'Billing Type' })).not.toBeInTheDocument();
 expect(screen.queryByRole('columnheader', { name: 'Budget' })).not.toBeInTheDocument();
 expect(screen.queryByText('One-Time')).not.toBeInTheDocument();
 expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
 expect(screen.getAllByRole('columnheader')).toHaveLength(5);
 expect(screen.queryByRole('button', { name: 'Edit project' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Delete project' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Create Project' })).not.toBeInTheDocument();
});
it('keeps readable status tabs connected to server filters', async () => {
 mount(); await screen.findByRole('link', { name: 'Website' });
 fireEvent.click(screen.getByRole('button', { name: 'On hold' }));
 await waitFor(() => expect(mocks.get).toHaveBeenCalledWith(expect.stringContaining('status=ON_HOLD')));
 expect(screen.getByRole('button', { name: 'On hold' })).toHaveAttribute('aria-pressed', 'true');
});

it('hides billing type for clients while keeping their budget visible', async () => {
 mocks.role = 'CLIENT'; mount();
 await screen.findByRole('link', { name: 'Website' });
 expect(screen.queryByRole('columnheader', { name: 'Billing Type' })).not.toBeInTheDocument();
 expect(screen.queryByText('One-Time')).not.toBeInTheDocument();
 expect(screen.getByRole('columnheader', { name: 'Budget' })).toBeInTheDocument();
 expect(screen.getByText('$0.00')).toBeInTheDocument();
 expect(screen.getAllByRole('columnheader')).toHaveLength(6);
});
