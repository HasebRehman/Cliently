import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { InvoiceListPage } from '../pages/invoices/InvoiceListPage.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', get: vi.fn(), patch: vi.fn(), downloadPdf: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrg: { currency: 'USD' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><InvoiceListPage /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => {
 cleanup(); vi.clearAllMocks(); mocks.role = 'OWNER';
 mocks.downloadPdf.mockResolvedValue(undefined);
 mocks.get.mockResolvedValue({ data: [{ id: 'i1', number: 'INV-100', status: 'DRAFT', total: 150, issueDate: '2026-12-01', dueDate: '2026-12-30', client: { id: 'c', name: 'Jane', company: 'Studio', email: '' } }], pagination: { total: 1, totalPages: 1 } });
});
it('keeps invoice links, download and draft-delete confirmation working without offering send for missing emails', async () => {
 mount();
 expect(await screen.findByRole('link', { name: 'INV-100' })).toHaveAttribute('href', '/invoices/i1');
 expect(screen.getByRole('link', { name: 'Create Invoice' })).toHaveAttribute('href', '/invoices/new');
 expect(screen.getByRole('link', { name: 'Edit draft invoice' })).toHaveAttribute('href', '/invoices/i1/edit');
 expect(screen.queryByRole('button', { name: 'Send invoice' })).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
 await waitFor(() => expect(mocks.downloadPdf).toHaveBeenCalledWith('/invoices/i1/pdf', 'invoice-INV-100.pdf'));
 fireEvent.click(screen.getByRole('button', { name: 'Delete draft invoice' }));
 expect(screen.getByRole('dialog')).toHaveTextContent('Delete Draft Invoice?');
});
it('keeps owner-only invoice actions hidden from clients', async () => {
 mocks.role = 'CLIENT'; mount(); await screen.findByRole('link', { name: 'INV-100' });
 expect(screen.queryByRole('link', { name: 'Create Invoice' })).not.toBeInTheDocument();
 expect(screen.queryByRole('link', { name: 'Edit draft invoice' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Delete draft invoice' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Draft' })).not.toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
});
it('preserves readable status tabs and server search filters', async () => {
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 fireEvent.click(screen.getByRole('button', { name: 'Sent' }));
 await waitFor(() => expect(mocks.get).toHaveBeenCalledWith(expect.stringContaining('status=SENT')));
 expect(screen.getByRole('button', { name: 'Sent' })).toHaveAttribute('aria-pressed', 'true');
 fireEvent.change(screen.getByRole('textbox', { name: 'Search invoices' }), { target: { value: 'Jane' } });
 await waitFor(() => expect(mocks.get).toHaveBeenCalledWith(expect.stringContaining('search=Jane')));
});

it('requires payment confirmation before marking paid', async () => {
 mocks.patch.mockResolvedValue({ id: 'i1', status: 'PAID' });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 fireEvent.click(screen.getByRole('button', { name: 'Invoice status' }));
 fireEvent.click(screen.getByRole('option', { name: 'Paid' }));
 expect(screen.getByRole('dialog')).toHaveTextContent('permanently locks');
 expect(mocks.patch).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/invoices/i1/status', { status: 'PAID' }));
});
it.each([null, '', '   '])('hides Sent for a client without an email (%s)', async (email) => {
 mocks.get.mockResolvedValue({ data: [{ id: 'i1', number: 'INV-100', status: 'DRAFT', total: 150, client: { name: 'Jane', email } }], pagination: { total: 1, totalPages: 1 } });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 fireEvent.click(screen.getByRole('button', { name: 'Invoice status' }));
 expect(screen.queryByRole('option', { name: 'Sent' })).not.toBeInTheDocument();
 expect(screen.getByRole('option', { name: 'Paid' })).toBeInTheDocument();
 expect(screen.getByRole('option', { name: 'Cancelled' })).toBeInTheDocument();
});
it('also hides Sent for a client with an email', async () => {
 mocks.get.mockResolvedValue({ data: [{ id: 'i1', number: 'INV-100', status: 'DRAFT', total: 150, client: { name: 'Jane', email: 'jane@example.com' } }], pagination: { total: 1, totalPages: 1 } });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 fireEvent.click(screen.getByRole('button', { name: 'Invoice status' }));
 expect(screen.queryByRole('option', { name: 'Sent' })).not.toBeInTheDocument();
});
it('shows a locked paid badge without a status dropdown', async () => {
 mocks.get.mockResolvedValue({ data: [{ id: 'i1', number: 'INV-100', status: 'PAID', total: 150, client: { name: 'Jane' } }], pagination: { total: 1, totalPages: 1 } });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 expect(screen.queryByRole('button', { name: 'Invoice status' })).not.toBeInTheDocument();
 expect(screen.getByLabelText('Paid invoice locked')).toBeInTheDocument();
});

it.each(['SENT', 'VIEWED', 'OVERDUE'])('displays the existing %s status while offering only Paid and Cancelled', async status => {
 mocks.get.mockResolvedValue({ data: [{ id: 'i1', number: 'INV-100', status, total: 150, client: { name: 'Jane', email: 'jane@example.com' } }], pagination: { total: 1, totalPages: 1 } });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 const control = screen.getByRole('button', { name: 'Invoice status' });
 expect(control).toHaveTextContent(status.charAt(0) + status.slice(1).toLowerCase());
 fireEvent.click(control);
 expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Paid', 'Cancelled']);
 expect(screen.getByRole('option', { name: 'Paid' })).toBeInTheDocument();
 expect(screen.getByRole('option', { name: 'Cancelled' })).toBeInTheDocument();
});

it('keeps pagination visible for a single page with disabled boundary buttons', async () => {
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
 expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
 expect(screen.getByText('Showing 1-1 of 1 invoices')).toBeInTheDocument();
});
it('requests five invoices per page, keeps filters, and resets paging on search and status changes', async () => {
 mocks.get.mockImplementation(async (path: string) => {
  const params = new URLSearchParams(path.split('?')[1]); const page = Number(params.get('page'));
  return { data: [{ id: `i${page}`, number: `INV-PAGE-${page}`, status: 'PAID', total: 100, client: { name: 'Jane' } }], pagination: { total: 11, totalPages: 3 } };
 });
 mount(); await screen.findByRole('link', { name: 'INV-PAGE-1' });
 expect(mocks.get).toHaveBeenCalledWith(expect.stringContaining('page=1&limit=5'));
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 await screen.findByRole('link', { name: 'INV-PAGE-2' });
 expect(screen.getByText('Showing 6-10 of 11 invoices')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 await screen.findByRole('link', { name: 'INV-PAGE-3' });
 expect(screen.getByText('Showing 11-11 of 11 invoices')).toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
 fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
 await screen.findByRole('link', { name: 'INV-PAGE-2' });
 fireEvent.change(screen.getByRole('textbox', { name: 'Search invoices' }), { target: { value: 'Jane' } });
 await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith(expect.stringContaining('page=1&limit=5&sortBy=createdAt&sortOrder=desc&search=Jane')));
 await screen.findByRole('link', { name: 'INV-PAGE-1' });
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 await screen.findByRole('link', { name: 'INV-PAGE-2' });
 fireEvent.click(screen.getByRole('button', { name: 'Sent' }));
 await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith(expect.stringContaining('page=1&limit=5&sortBy=createdAt&sortOrder=desc&search=Jane&status=SENT')));
});
it('returns to the last available page when invoices disappear from the current page', async () => {
 mocks.get.mockImplementation(async (path: string) => {
  const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
  return { data: page === 1 ? [{ id: 'i1', number: 'INV-100', status: 'PAID', total: 100, client: { name: 'Jane' } }] : [], pagination: { total: page === 1 ? 6 : 5, totalPages: page === 1 ? 2 : 1 } };
 });
 mount(); await screen.findByRole('link', { name: 'INV-100' });
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith(expect.stringContaining('page=2')));
 await screen.findByRole('link', { name: 'INV-100' });
 await waitFor(() => expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled());
});
