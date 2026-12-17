import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InvoiceFormPage } from '../pages/invoices/InvoiceFormPage.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
it.each(['2026-12-24T00:00:00.000Z', null])('uses the project local creation date when selecting a project (deadline: %s)', async (deadline) => {
 const createdAt = new Date(2026, 11, 17, 1, 30).toISOString();
 mocks.get.mockImplementation((path: string) => Promise.resolve(path.startsWith('/clients') ? { data: [{ id: 'client', name: 'Acme' }] } : path.startsWith('/projects') ? { data: [{ id: 'project', name: 'Local date project', createdAt, deadline, budget: 420 }] } : { currency: 'USD', defaultTaxRate: 0 }));
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/invoices/new?clientId=client&projectId=project']}><InvoiceFormPage /></MemoryRouter></QueryClientProvider>);
 await waitFor(() => expect(screen.getByText('Dec 17, 2026')).toBeInTheDocument());
});

it('uses styled selectors and submits the chosen client and line item', async () => {
 mocks.get.mockImplementation((path: string) => Promise.resolve(path.startsWith('/clients') ? { data: [{ id: 'client', name: 'Acme' }] } : path.startsWith('/projects') ? { data: [] } : { currency: 'USD', defaultTaxRate: 0 }));
 mocks.post.mockResolvedValue({ id: 'invoice' });
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><InvoiceFormPage /></MemoryRouter></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button', { name: 'Select Client' }));
 fireEvent.click(await screen.findByRole('option', { name: 'Acme' }));
 expect(screen.getByRole('button', { name: 'Linked Project' })).not.toBeDisabled();
 expect(document.querySelector('select')).toBeNull();
 expect(document.querySelector('input[type="date"]')).toBeNull();
 fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Website design' } });
 fireEvent.change(screen.getByLabelText('Rate (USD)'), { target: { value: '150' } });
 fireEvent.click(screen.getByRole('button', { name: 'Create Invoice' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/invoices', expect.objectContaining({ clientId: 'client', projectId: null, items: [{ description: 'Website design', qty: 1, rate: 150 }] })));
});

it('populates edit fields from saved invoice relations even if dropdown lists omit them', async () => {
 const invoice = { id: 'saved', number: 'INV-001', client: { id: 'saved-client', name: 'Saved Client' }, project: { id: 'saved-project', name: 'Saved Project' }, issueDate: '2026-12-02T00:00:00.000Z', dueDate: '2026-12-30T00:00:00.000Z', items: [{ description: 'Saved deliverable', qty: '2', rate: '120' }], notes: 'Saved notes', terms: 'Saved terms', discount: 10 };
 mocks.get.mockImplementation((path: string) => Promise.resolve(path === '/invoices/saved' ? invoice : path.startsWith('/clients') || path.startsWith('/projects') ? { data: [] } : { currency: 'USD', defaultTaxRate: 0 }));
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/invoices/saved/edit']}><Routes><Route path="/invoices/:id/edit" element={<InvoiceFormPage />} /></Routes></MemoryRouter></QueryClientProvider>);
 await waitFor(() => expect(screen.getByRole('button', { name: 'Select Client' })).toHaveTextContent('Saved Client'));
 expect(screen.getByRole('button', { name: 'Linked Project' })).toHaveTextContent('Saved Project');
 expect(screen.getByRole('button', { name: 'Linked Project' })).not.toBeDisabled();
 expect(screen.getByLabelText('Description')).toHaveValue('Saved deliverable');
 expect(screen.getByLabelText('Quantity')).toHaveValue(2);
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(120);
 expect(screen.getByLabelText('Notes to Client')).toHaveValue('Saved notes');
});
