import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ClientDetailPage } from '../pages/clients/ClientDetailPage.js';
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: 'OWNER', activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: vi.fn(async (url: string) => url.startsWith('/clients/') ? { id: 'c', name: 'Jane Client', email: 'long.address@example.com', phone: '+1234567890', address: 'Full billing address', company: 'Studio', status: 'ACTIVE', userId: 'u', createdAt: '2026-01-01', summary: { totalBilled: 1234.50, totalPaid: 0, totalPending: 1234.50 } } : url.startsWith('/projects') ? { data: [{ id: 'p', name: 'Website project', status: 'ACTIVE', budget: 200, createdAt: '2026-01-01' }], pagination: { total: 75 } } : { data: [{ id: 'i', number: 'INV-1', status: 'SENT', total: 100, dueDate: '2026-02-01' }], pagination: { total: 60 } }) } }));
it('shows full contact information and server-wide totals while preserving project and invoice navigation', async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/clients/c']}><Routes><Route path="/clients/:id" element={<ClientDetailPage />} /></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole('heading', { name: 'Jane Client' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'long.address@example.com' })).toHaveAttribute('href', 'mailto:long.address@example.com');
  expect(screen.getByRole('link', { name: '+1234567890' })).toHaveAttribute('href', 'tel:+1234567890');
  expect(screen.getByText('$1,234.50')).toBeInTheDocument();
  expect(screen.getByText('75')).toBeInTheDocument();
  expect(screen.getByText('60')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Website project' })).toHaveAttribute('href', '/projects/p');
  expect(screen.getByRole('link', { name: 'INV-1' })).toHaveAttribute('href', '/invoices/i');
});
