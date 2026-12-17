import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InvoiceFormPage } from '../pages/invoices/InvoiceFormPage.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), error: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: mocks.error }) }));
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

it('fills a milestone invoice with its amount and dates and resets when switching projects', async () => {
 vi.clearAllMocks();
 const createdAt = new Date(2026, 11, 17, 1, 30).toISOString();
 const projects = [{ id: 'phases', name: 'Website', billingType: 'MILESTONE_BASED', budget: 1580, createdAt, deadline: '2026-12-31', milestones: [
  { id: 'm1', title: 'Discovery', budget: 200, createdAt, deadline: '2026-12-19', status: 'PENDING' },
  { id: 'm2', title: 'Redesign', budget: 650, createdAt, deadline: '2026-12-22', status: 'IN_PROGRESS' },
  { id: 'cancelled', title: 'Old phase', budget: 300, createdAt, status: 'CANCELLED' },
 ] }, { id: 'one-time', name: 'Single delivery', billingType: 'ONE_TIME', budget: 420, createdAt, deadline: '2026-12-24' }];
 mocks.get.mockImplementation((path: string) => Promise.resolve(path.startsWith('/clients') ? { data: [{ id: 'client', name: 'Acme' }] } : path.startsWith('/projects') ? { data: projects } : { currency: 'USD', defaultTaxRate: 0 }));
 mocks.post.mockResolvedValue({ id: 'invoice' });
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/invoices/new?clientId=client&projectId=phases']}><InvoiceFormPage /></MemoryRouter></QueryClientProvider>);
 const milestoneControl = await screen.findByRole('button', { name: 'Select Milestone' });
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(0);
 fireEvent.click(milestoneControl);
 expect(screen.queryByRole('option', { name: /Old phase/ })).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('option', { name: /Discovery/ }));
 expect(screen.getByLabelText('Description')).toHaveValue('Website - Discovery');
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(200);
 expect(screen.getByText('Dec 17, 2026')).toBeInTheDocument();
 expect(screen.getByText('Dec 19, 2026')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Select Milestone' }));
 fireEvent.click(screen.getByRole('option', { name: /Redesign/ }));
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(650);
 expect(screen.getByLabelText('Description')).toHaveValue('Website - Redesign');
 expect(screen.getByText('Dec 22, 2026')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Create Invoice' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/invoices', expect.objectContaining({ projectId: 'phases', issueDate: '2026-12-17T00:00:00.000Z', dueDate: '2026-12-22T00:00:00.000Z', items: [{ description: 'Website - Redesign', qty: 1, rate: 650 }] })));
 expect(mocks.post.mock.calls[0][1]).not.toHaveProperty('milestoneId');
 fireEvent.click(screen.getByRole('button', { name: 'Linked Project' }));
 fireEvent.click(screen.getByRole('option', { name: 'Single delivery' }));
 await waitFor(() => expect(screen.getByLabelText('Rate (USD)')).toHaveValue(420));
 expect(screen.queryByRole('button', { name: 'Select Milestone' })).not.toBeInTheDocument();
 expect(screen.getByLabelText('Description')).toHaveValue('Single delivery - Project Deliverables');
 fireEvent.click(screen.getByRole('button', { name: 'Linked Project' }));
 fireEvent.click(screen.getByRole('option', { name: 'Website' }));
 expect(await screen.findByRole('button', { name: 'Select Milestone' })).toHaveTextContent('Choose a milestone...');
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(0);
 expect(screen.getByLabelText('Description')).toHaveValue('');
});
it('requires choosing a milestone and does not borrow the project deadline for undated milestones', async () => {
 vi.clearAllMocks();
 const createdAt = new Date(2026, 11, 17).toISOString();
 mocks.get.mockImplementation((path: string) => Promise.resolve(path.startsWith('/clients') ? { data: [{ id: 'client', name: 'Acme' }] } : path.startsWith('/projects') ? { data: [{ id: 'phases', name: 'Website', billingType: 'MILESTONE_BASED', createdAt, deadline: '2026-12-31', milestones: [{ id: 'undated', title: 'Undated', budget: 0, createdAt, deadline: null, status: 'PENDING' }] }] } : { currency: 'USD', defaultTaxRate: 0 }));
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/invoices/new?clientId=client&projectId=phases']}><InvoiceFormPage /></MemoryRouter></QueryClientProvider>);
 await screen.findByRole('button', { name: 'Select Milestone' });
 fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Manual item' } });
 fireEvent.click(screen.getByRole('button', { name: 'Create Invoice' }));
 await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Please select a milestone for this invoice.'));
 expect(mocks.post).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button', { name: 'Select Milestone' }));
 fireEvent.click(screen.getByRole('option', { name: /Undated/ }));
 expect(screen.getByLabelText('Rate (USD)')).toHaveValue(0);
 expect(screen.queryByText('Synced with project deadline')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Create Invoice' }));
 expect(await screen.findByText('Due date is required')).toBeInTheDocument();
});
