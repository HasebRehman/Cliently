import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { Invoice } from '../../types/invoice.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { InvoiceStatusControl } from '../../components/invoices/InvoiceStatusControl.js';
import { InvoiceStatusBadge } from '../../components/ui/Badge.js';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table.js';
import { TableSkeleton } from '../../components/ui/Skeleton.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { Pagination } from '../../components/ui/Pagination.js';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.js';
import { formatDate, formatMoney, getFriendlyErrorMessage } from '../../lib/utils.js';
import {
  FileText,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  Download,
  Send,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const InvoiceListPage: React.FC = () => {
  const { currentRole, activeOrg } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const limit = 5;

  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sortBy: 'createdAt',
    sortOrder: 'desc',
    ...(search ? { search } : {}),
    ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
  });

  const { data, isLoading, isFetching, isPlaceholderData, isError, error: fetchError, refetch } = useQuery({
    queryKey: ['invoices', { page, limit, search, statusFilter }],
    queryFn: () => api.get<{ data: Invoice[]; pagination: any }>(`/invoices?${queryParams.toString()}`),
    placeholderData: keepPreviousData,
  });

  const deleteMutation = useMutation({
    mutationFn: (invoiceId: string) => api.delete(`/invoices/${invoiceId}`),
    onSuccess: () => {
      success('Draft invoice deleted successfully');
      setInvoiceToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['organization', 'current'] });
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const sendMutation = useMutation({
    mutationFn: (invoiceId: string) => api.post(`/invoices/${invoiceId}/send`),
    onSuccess: () => {
      success('Invoice sent to client successfully!');
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const handleDownloadPdf = async (invoice: Invoice) => {
    try {
      setDownloadingId(invoice.id);
      await api.downloadPdf(`/invoices/${invoice.id}/pdf`, `invoice-${invoice.number}.pdf`);
      success(`Downloaded invoice ${invoice.number}`);
    } catch (err) {
      error(getFriendlyErrorMessage(err));
    } finally {
      setDownloadingId(null);
    }
  };

  const invoices: Invoice[] = Array.isArray(data) ? data : (data?.data || []);
  const pagination = (data as any)?.pagination || { total: invoices.length, totalPages: 1, page: 1 };
  const totalPages = Math.max(1, pagination.totalPages);
  useEffect(() => {
    if (data && !isPlaceholderData && page > totalPages) setPage(totalPages);
  }, [data, isPlaceholderData, page, totalPages]);
  const currency = activeOrg?.currency || 'USD';

  const statusTabs = currentRole === 'CLIENT'
    ? ['ALL', 'SENT', 'VIEWED', 'PAID', 'OVERDUE']
    : ['ALL', 'DRAFT', 'SENT', 'VIEWED', 'PAID', 'OVERDUE', 'CANCELLED'];

  return (
    <div className="space-y-6 pb-6">
      {/* 1. Header Banner - Brand Theme */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#070F2B] via-[#121637] to-[#1B1A55] p-6 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-28 h-80 w-80 rounded-full border-[32px] border-white/[0.025]" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <h1 className="text-3xl font-bold text-white tracking-tight font-heading">
              Invoices
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {currentRole === 'CLIENT' ? 'Your invoices, payment details, and billing documents in one place.' : 'Keep billing organized. Create invoices, follow payments, and share polished PDF documents.'}
            </p>
          </div>

          {currentRole !== 'CLIENT' && (
            <Link to="/invoices/new" className="inline-flex w-fit shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-bold text-[#1B1A55] shadow-sm transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
              <Plus className="w-4 h-4" /> Create Invoice
            </Link>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col 2xl:flex-row items-start 2xl:items-center justify-between gap-4 p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div className="w-full 2xl:max-w-sm">
          <Input
            placeholder="Search by invoice number or client..."
            aria-label="Search invoices"
            className="bg-slate-50 border-slate-200 shadow-none"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            leftAddon={<Search className="w-4 h-4 text-slate-400" />}
          />
        </div>

        <div className="flex w-fit max-w-full items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-slate-100 border border-slate-200/80 rounded-xl shrink-0">
          {statusTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={statusFilter === tab}
              onClick={() => {
                setStatusFilter(tab);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer font-heading ${
                statusFilter === tab
                  ? 'bg-[#070F2B] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              {tab === 'ALL' ? 'All Invoices' : tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table */}
      <div key={statusFilter} className="tab-transition">
        {isLoading ? (
          <TableSkeleton rows={5} columns={7} />
        ) : isError ? (
          <ErrorState error={fetchError} onRetry={refetch} />
        ) : invoices.length === 0 ? (
          <div className="py-20 px-6 text-center bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 shadow-inner">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">No invoices found</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                {search || statusFilter !== 'ALL'
                  ? 'No invoices matched your filter criteria.'
                  : currentRole === 'CLIENT'
                  ? 'Invoices will appear here once shared by your workspace.'
                  : 'Create your first invoice to bill clients and share PDF billing documents.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Table className="min-w-[1040px]">
              <TableHeader className="bg-blue-50 text-[#535C91] border-b border-blue-100">
              <TableRow>
                <TableHead className="text-[#535C91]">Invoice #</TableHead>
                <TableHead className="text-[#535C91]">Client</TableHead>
                <TableHead className="text-[#535C91]">Status</TableHead>
                <TableHead className="text-[#535C91]">Issue Date</TableHead>
                <TableHead className="text-[#535C91]">Due Date</TableHead>
                <TableHead className="text-[#535C91]">Total Amount</TableHead>
                <TableHead className="text-right text-[#535C91]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => (
                <TableRow key={inv.id} className="hover:bg-indigo-50/30">
                  <TableCell className="py-5">
                    <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-[#535C91]"><FileText className="h-4 w-4" /></span>
                    <Link
                      to={`/invoices/${inv.id}`}
                      className="font-semibold text-[#535C91] hover:text-[#1B1A55] hover:underline transition"
                    >
                      {inv.number}
                    </Link>
                    </div>
                  </TableCell>
                  <TableCell>
                    {inv.client ? (
                      <div>
                        {currentRole !== 'CLIENT' ? (
                          <Link
                            to={`/clients/${inv.client.id}`}
                            className="text-xs font-semibold text-slate-800 hover:text-[#535C91] underline-offset-2 hover:underline"
                          >
                            {inv.client.name}
                          </Link>
                        ) : (
                          <span className="text-xs font-semibold text-slate-800">{inv.client.name}</span>
                        )}
                        {inv.client.company && (
                          <div className="text-[11px] text-slate-400">{inv.client.company}</div>
                        )}
                      </div>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    {currentRole === 'OWNER' ? <InvoiceStatusControl id={inv.id} status={inv.status} /> : <InvoiceStatusBadge status={inv.status} />}
                  </TableCell>
                  <TableCell className="text-slate-600">{formatDate(inv.issueDate)}</TableCell>
                  <TableCell className="text-slate-600">{formatDate(inv.dueDate)}</TableCell>
                  <TableCell className="font-bold text-slate-900">
                    {formatMoney(inv.total, currency)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1 rounded-xl border border-slate-100 bg-slate-50/70 p-1">
                      <Link to={`/invoices/${inv.id}`} aria-label="View invoice" title="View invoice"
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-[#535C91]">
                        <Eye className="w-4 h-4" />
                      </Link>

                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Download PDF"
                        title="Download PDF"
                        onClick={() => handleDownloadPdf(inv)}
                        isLoading={downloadingId === inv.id}
                        className="p-1.5 text-slate-500 hover:text-slate-900"
                      >
                        <Download className="w-4 h-4" />
                      </Button>

                      {currentRole !== 'CLIENT' && inv.status === 'DRAFT' && (
                        <>
                          {Boolean(inv.client?.email?.trim()) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Send invoice"
                            title="Send Invoice"
                            onClick={() => sendMutation.mutate(inv.id)}
                            isLoading={sendMutation.isPending}
                            className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                          >
                            <Send className="w-4 h-4" />
                          </Button>
                          )}

                          <Link to={`/invoices/${inv.id}/edit`} aria-label="Edit draft invoice" title="Edit draft invoice"
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-[#535C91]">
                            <Edit2 className="w-4 h-4" />
                          </Link>

                          {currentRole === 'OWNER' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="Delete draft invoice"
                              onClick={() => setInvoiceToDelete(inv)}
                              className="p-1.5 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div aria-label="Invoice pagination" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2 text-xs text-slate-500">
            <span>Showing {(page - 1) * limit + 1}-{Math.min(page * limit, pagination.total)} of {pagination.total} invoices</span>
            <Pagination currentPage={page} totalPages={totalPages} totalItems={pagination.total} onPageChange={setPage} isLoading={isFetching} />
          </div>
        </div>
      )}
      </div>

      {/* Confirm Delete Draft Dialog */}
      <ConfirmDialog
        isOpen={Boolean(invoiceToDelete)}
        onClose={() => setInvoiceToDelete(null)}
        onConfirm={() => invoiceToDelete && deleteMutation.mutate(invoiceToDelete.id)}
        title="Delete Draft Invoice?"
        message={`Are you sure you want to permanently delete draft invoice ${invoiceToDelete?.number}?`}
        confirmLabel="Delete Invoice"
        isDestructive={true}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};
