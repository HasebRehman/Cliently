import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ClientListPage } from '../pages/clients/ClientListPage.js';
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: 'OWNER', activeOrgId: 'org' }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: vi.fn(async (url: string) => url === '/clients/summary' ? { total: 12, active: 10, archived: 2, connected: 6 } : { data: [{ id: 'c', name: 'Jane Client', email: 'jane@example.com', company: 'Studio', status: 'ACTIVE', userId: 'u', _count: { projects: 3 } }], pagination: { total: 12, totalPages: 3, page: 1 } }) } }));
it('shows the client directory without summary cards and preserves row actions', async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><ClientListPage /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole('link', { name: 'Jane Client' })).toHaveAttribute('href', '/clients/c');
  expect(screen.queryByText('Total clients')).not.toBeInTheDocument();
  expect(screen.queryByText('Portal connected')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Edit client' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add Client' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Search clients' })).toBeInTheDocument();
});
