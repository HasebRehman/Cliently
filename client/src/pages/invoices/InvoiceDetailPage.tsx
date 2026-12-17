import React, { useState, useLayoutEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { Invoice } from '../../types/invoice.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { InvoiceStatusControl } from '../../components/invoices/InvoiceStatusControl.js';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Modal } from '../../components/ui/Modal.js';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.js';
import { InvoiceStatusBadge } from '../../components/ui/Badge.js';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table.js';
import { CardSkeleton } from '../../components/ui/Skeleton.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { formatDate, formatMoney, getFriendlyErrorMessage } from '../../lib/utils.js';
import {
  ArrowLeft,
  Download,
  Send,
  Eye,
  Edit2,
  Trash2,
  XCircle,
  Building,
  Mail,
  AlertCircle,
  FileText,
  Calendar,
  FolderKanban,
} from 'lucide-react';

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [id]);
  const navigate = useNavigate();
  const { currentRole, activeOrg } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isViewing, setIsViewing] = useState(false);

  // Fetch invoice details
  const {
    data: invoice,
    isLoading,
    isError,
    error: fetchError,
    refetch,
  } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api.get<Invoice>(`/invoices/${id}`),
    enabled: Boolean(id),
  });

  const sendMutation = useMutation({
    mutationFn: () => api.post(`/invoices/${id}/send`),
    onSuccess: () => {
      success('Invoice sent to client successfully!');
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const resendMutation = useMutation({
    mutationFn: () => api.post(`/invoices/${id}/resend`),
    onSuccess: () => {
      success('Invoice resent to client email!');
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => api.post(`/invoices/${id}/cancel`, { reason }),
    onSuccess: () => {
      success('Invoice has been cancelled');
      setIsCancelModalOpen(false);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/invoices/${id}`),
    onSuccess: () => {
      success('Draft invoice deleted');
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/invoices');
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const handleViewPdf = async () => {
    if (!invoice) return;
    setIsViewing(true);
    try { await api.viewPdf(`/invoices/${invoice.id}/pdf`); }
    catch (err) { error(getFriendlyErrorMessage(err)); }
    finally { setIsViewing(false); }
  };

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    try {
      setIsDownloading(true);
      await api.downloadPdf(`/invoices/${invoice.id}/pdf`, `invoice-${invoice.number}.pdf`);
      success(`Downloaded invoice ${invoice.number}`);
    } catch (err) {
      error(getFriendlyErrorMessage(err));
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !invoice) {
    return <ErrorState error={fetchError} onRetry={refetch} title="Invoice not found" />;
  }

  const currency = invoice.organization?.currency || activeOrg?.currency || 'USD';
  const isDraft = invoice.status === 'DRAFT';
  const hasClientEmail = Boolean(invoice.client?.email?.trim());
  const canSend = isDraft && currentRole === 'OWNER' && hasClientEmail;
  const canResend = (invoice.status === 'SENT' || invoice.status === 'VIEWED' || invoice.status === 'OVERDUE') && currentRole === 'OWNER' && hasClientEmail;
  const canCancel = (invoice.status === 'SENT' || invoice.status === 'VIEWED' || invoice.status === 'OVERDUE') && currentRole === 'OWNER';
  const canEdit = isDraft && currentRole === 'OWNER';
  const canDelete = isDraft && currentRole === 'OWNER';

  return (
    <div className="space-y-6 pb-8 animate-in fade-in duration-200">
      {/* Back and Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/invoices"
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-indigo-200 hover:text-[#535C91] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Invoices
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {currentRole === 'OWNER' && <InvoiceStatusControl id={invoice.id} status={invoice.status} clientEmail={invoice.client?.email} />}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleDownloadPdf}
            isLoading={isDownloading}
          >
            Download PDF
          </Button>

          <Button variant="secondary" size="sm" leftIcon={<Eye className="w-4 h-4" />} onClick={handleViewPdf} isLoading={isViewing}>
            View PDF
          </Button>

          {canEdit && (
            <Link to={`/invoices/${invoice.id}/edit`}>
              <Button variant="secondary" size="sm" leftIcon={<Edit2 className="w-4 h-4" />}>
                Edit Draft
              </Button>
            </Link>
          )}

          {canSend && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Send className="w-4 h-4" />}
              onClick={() => sendMutation.mutate()}
              isLoading={sendMutation.isPending}
            >
              Send Invoice
            </Button>
          )}

          {canResend && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Send className="w-4 h-4" />}
              onClick={() => resendMutation.mutate()}
              isLoading={resendMutation.isPending}
            >
              Resend Email
            </Button>
          )}

          {canCancel && (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<XCircle className="w-4 h-4" />}
              onClick={() => setIsCancelModalOpen(true)}
            >
              Cancel Invoice
            </Button>
          )}

          {canDelete && (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="w-4 h-4" />}
              onClick={() => setIsDeleteDialogOpen(true)}
            >
              Delete Draft
            </Button>
          )}
        </div>
      </div>

      {/* Invoice Document Canvas */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-sm space-y-6">
        {/* Document Header */}
        <div className="-mx-5 -mt-5 sm:-mx-8 sm:-mt-8 rounded-t-2xl bg-gradient-to-br from-[#070F2B] via-[#0c163d] to-[#1B1A55] text-white p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div className="p-3 rounded-xl bg-[#1B1A55] border border-[#535C91]/50 shrink-0"><FileText className="w-6 h-6 text-[#9290C3]" /></div>
              <div className="min-w-0">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-1">Invoice</p>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight break-words">{invoice.number}</h1>
                <p className="text-sm text-slate-300 mt-2 break-words">{invoice.organization?.name || activeOrg?.name}</p>
              </div>
            </div>
            <div className="self-start"><InvoiceStatusBadge status={invoice.status} /></div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#9290C3] font-bold mb-1.5">Issue Date</p>
              <p className="text-sm font-semibold flex items-center gap-2 text-white">
                <Calendar className="w-4 h-4 text-[#9290C3]" />
                {formatDate(invoice.issueDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#9290C3] font-bold mb-1.5">Payment Due</p>
              <p className="text-sm font-semibold flex items-center gap-2 text-white">
                <Calendar className="w-4 h-4 text-[#9290C3]" />
                {formatDate(invoice.dueDate)}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] uppercase tracking-wider text-[#9290C3] font-bold mb-1.5">Invoice Total</p>
              <p className="text-xl font-black text-white tabular-nums">{formatMoney(invoice.total, currency)}</p>
            </div>
          </div>
          {invoice.paidAt && <p className="text-xs text-emerald-300 font-semibold">Paid on {formatDate(invoice.paidAt)}</p>}
          {invoice.cancelledAt && <p className="text-xs text-rose-300 font-semibold">Cancelled on {formatDate(invoice.cancelledAt)}</p>}
        </div>

        {/* Bill To & Project Info */}
        <div className={`grid grid-cols-1 gap-4 text-xs ${invoice.project ? 'sm:grid-cols-2' : ''}`}>
          <div className="space-y-3 p-5 bg-slate-50/70 rounded-xl border border-slate-200">
            <span className="text-slate-500 font-bold uppercase tracking-wider block">Billed To</span>
            {invoice.client ? (
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{invoice.client.name}</p>
                {invoice.client.company && (
                  <p className="text-slate-700 flex items-center gap-1.5 font-medium">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    {invoice.client.company}
                  </p>
                )}
                {invoice.client.email && (
                  <a href={`mailto:${invoice.client.email}`} className="text-slate-500 hover:text-[#535C91] flex items-center gap-1.5 break-all">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />{invoice.client.email}
                  </a>
                )}
                {invoice.client.address && (
                  <p className="text-slate-600 mt-1 whitespace-pre-wrap">{invoice.client.address}</p>
                )}
              </div>
            ) : (
              <p className="text-slate-500">Client details not available</p>
            )}
          </div>

          {invoice.project && (
            <div className="space-y-3 p-5 bg-slate-50/70 rounded-xl border border-slate-200">
              <span className="text-slate-500 font-bold uppercase tracking-wider block"><span className="inline-flex items-center gap-2"><FolderKanban className="w-3.5 h-3.5" />Project Reference</span></span>
              <p className="text-sm font-bold text-slate-900">{invoice.project.name}</p>
              <Link
                to={`/projects/${invoice.project.id}`}
                className="text-[#535C91] hover:text-[#070F2B] no-underline hover:no-underline inline-block mt-1 font-semibold transition-colors"
              >
                View Project Details &rarr;
              </Link>
            </div>
          )}
        </div>

        {/* Line Items Table */}
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Invoice Items</h2>
          <Table>
            <TableHeader className="bg-[#EEF4FF] text-[#1B1A55] border-b border-[#DCE7FE] shadow-none">
              <TableRow>
                <TableHead className="text-[#1B1A55]">Description</TableHead>
                <TableHead className="text-center text-[#1B1A55]">Qty</TableHead>
                <TableHead className="text-right text-[#1B1A55]">Rate</TableHead>
                <TableHead className="text-right text-[#1B1A55]">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.items.map((item, idx) => (
                <TableRow key={item.id || idx}>
                  <TableCell className="font-semibold text-slate-800 whitespace-pre-wrap break-words min-w-[200px]">{item.description}</TableCell>
                  <TableCell className="text-center text-slate-600">{Number(item.qty)}</TableCell>
                  <TableCell className="text-right text-slate-600 whitespace-nowrap">{formatMoney(item.rate, currency)}</TableCell>
                  <TableCell className="text-right font-bold text-slate-900 whitespace-nowrap">
                    {formatMoney(item.amount, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Totals Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 pt-2 items-start">
          <div className="space-y-4 min-w-0 text-xs">
            {invoice.notes && (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Notes:</span>
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{invoice.notes}</p>
              </div>
            )}

            {invoice.terms && (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Terms & Payment Instructions:</span>
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{invoice.terms}</p>
              </div>
            )}

            {invoice.cancelReason && (
              <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 space-y-1 text-rose-800">
                <span className="font-bold text-rose-700 block flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> Cancellation Reason:
                </span>
                <p className="leading-relaxed whitespace-pre-wrap">{invoice.cancelReason}</p>
              </div>
            )}
          </div>

          <div className="w-full bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-200">Payment Summary</h2>
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-bold text-slate-800">{formatMoney(invoice.subtotal, currency)}</span>
            </div>

            {Number(invoice.discount) > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Discount:</span>
                <span>-{formatMoney(invoice.discount, currency)}</span>
              </div>
            )}

            {Number(invoice.taxRate) > 0 && Number(invoice.tax) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax ({Number(invoice.taxRate)}%):</span>
                <span className="font-bold text-slate-800">{formatMoney(invoice.tax, currency)}</span>
              </div>
            )}

            <div className="rounded-xl bg-[#070F2B] text-white p-4 flex justify-between items-center shadow-sm mt-2">
              <span className="text-xs uppercase tracking-wider font-bold text-[#9290C3]">Grand Total</span>
              <span className="text-xl font-black text-white tabular-nums">{formatMoney(invoice.total, currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Invoice Modal */}
      <Modal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        title="Cancel Invoice"
        description="Provide a mandatory reason for cancelling this issued invoice."
        size="md"
      >
        <div className="space-y-4">
          <Input
            label="Reason for Cancellation"
            required
            placeholder="e.g. Scope revised, replaced by invoice INV-0002"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <Button
              variant="secondary"
              onClick={() => setIsCancelModalOpen(false)}
              disabled={cancelMutation.isPending}
            >
              Dismiss
            </Button>
            <Button
              variant="danger"
              onClick={() => cancelMutation.mutate(cancelReason)}
              disabled={!cancelReason.trim()}
              isLoading={cancelMutation.isPending}
            >
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Draft Confirm Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title="Delete Draft Invoice?"
        message={`Are you sure you want to permanently delete draft ${invoice.number}?`}
        confirmLabel="Delete Invoice"
        isDestructive={true}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};
