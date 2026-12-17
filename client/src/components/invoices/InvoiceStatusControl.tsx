import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LockKeyhole } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useToast } from '../../contexts/ToastContext.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';
import { InvoiceStatus } from '../../types/invoice.js';
import { StyledDropdown } from '../ui/StyledDropdown.js';
import { InvoiceStatusBadge } from '../ui/Badge.js';
import { Modal } from '../ui/Modal.js';
import { Button } from '../ui/Button.js';

const transitions: Record<InvoiceStatus, InvoiceStatus[]> = {
  DRAFT: ['SENT', 'PAID', 'CANCELLED'], SENT: ['VIEWED', 'OVERDUE', 'PAID', 'CANCELLED'],
  VIEWED: ['OVERDUE', 'PAID', 'CANCELLED'], OVERDUE: ['PAID', 'CANCELLED'], PAID: [], CANCELLED: [],
};
const label = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
export const InvoiceStatusControl: React.FC<{ id: string; status: InvoiceStatus; clientEmail?: string | null }> = ({ id, status, clientEmail }) => {
  const availableTransitions = transitions[status].filter(next => next !== 'SENT' || Boolean(clientEmail?.trim()));
  const [pending, setPending] = useState<InvoiceStatus | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (next: InvoiceStatus) => api.patch(`/invoices/${id}/status`, { status: next }),
    onSuccess: () => {
      setPending(null);
      toast.success('Invoice status updated');
      for (const key of ['invoice', 'invoices', 'dashboard', 'client-dashboard', 'project', 'client']) void queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (err) => { toast.error(getFriendlyErrorMessage(err)); setPending(null); void queryClient.invalidateQueries({ queryKey: ['invoice'] }); void queryClient.invalidateQueries({ queryKey: ['invoices'] }); },
  });
  if (!transitions[status].length) return <div className="inline-flex items-center gap-2"><InvoiceStatusBadge status={status} />{status === 'PAID' && <span title="Paid invoices are locked" aria-label="Paid invoice locked"><LockKeyhole className="h-3.5 w-3.5 text-slate-400" /></span>}</div>;
  return <>
    <div className="w-36" onClick={(event) => event.stopPropagation()}>
      <StyledDropdown portal label="Invoice status" value={status} disabled={mutation.isPending} options={[status, ...availableTransitions].map(value => ({ value, label: label(value) }))} onChange={value => { if (value !== status) setPending(value as InvoiceStatus); }} />
    </div>
    {pending && <Modal isOpen onClose={() => { if (!mutation.isPending) setPending(null); }} title={pending === 'PAID' ? 'Mark invoice as paid?' : 'Change invoice status?'} description="Update the status of this invoice." size="md">
      <p className="text-sm leading-relaxed text-slate-600">{pending === 'PAID' ? 'Confirm that you have received the full payment. This records the remaining balance as paid and permanently locks the invoice status. Its PDF will display a red PAID stamp.' : `Set this invoice to ${label(pending)}? This updates its record without sending an email.`}</p>
      <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-4">
        <Button variant="secondary" disabled={mutation.isPending} onClick={() => setPending(null)}>Cancel</Button>
        <Button isLoading={mutation.isPending} onClick={() => mutation.mutate(pending)}>{pending === 'PAID' ? 'Confirm payment' : 'Update status'}</Button>
      </div>
    </Modal>}
  </>;
};
