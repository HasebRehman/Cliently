import React, { useState } from 'react';
import { useParams, Link, useNavigate, Navigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { Client } from '../../types/client.js';
import { Project } from '../../types/project.js';
import { Invoice } from '../../types/invoice.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Button } from '../../components/ui/Button.js';
import { InvoiceStatusBadge, ProjectStatusBadge } from '../../components/ui/Badge.js';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table.js';
import { CardSkeleton } from '../../components/ui/Skeleton.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.js';
import { ClientFormModal } from './ClientFormModal.js';
import { formatDate, formatMoney, getFriendlyErrorMessage } from '../../lib/utils.js';
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Building,
  Edit2,
  Trash2,
  MailCheck,
  FolderKanban,
  FileText,
  Plus,
  StickyNote,
  Send,
} from 'lucide-react';

export const ClientDetailPage: React.FC = () => {
  const { currentRole, activeOrg } = useAuth();

  if (currentRole !== 'OWNER') {
    return <Navigate to="/dashboard" replace />;
  }

  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  // Fetch client details
  const {
    data: client,
    isLoading,
    isError,
    error: fetchError,
    refetch,
  } = useQuery({
    queryKey: ['client', id],
    queryFn: () => api.get<Client>(`/clients/${id}`),
    enabled: Boolean(id),
  });

  // Fetch client projects
  const { data: projectsData } = useQuery({
    queryKey: ['projects', { clientId: id }],
    queryFn: () => api.get<{ data: Project[]; pagination?: { total: number } }>(`/projects?clientId=${id}&limit=50`),
    enabled: Boolean(id),
  });

  // Fetch client invoices
  const { data: invoicesData } = useQuery({
    queryKey: ['invoices', { clientId: id }],
    queryFn: () => api.get<{ data: Invoice[]; pagination?: { total: number } }>(`/invoices?clientId=${id}&limit=50`),
    enabled: Boolean(id),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/clients/${id}`),
    onSuccess: () => {
      success('Client archived / removed successfully');
      queryClient.removeQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/clients');
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const portalInviteMutation = useMutation({
    mutationFn: () => api.post(`/clients/${id}/portal-invite`),
    onSuccess: () => {
      success(`Client portal invitation sent to ${client?.name || 'client'} (${client?.email || ''})`);
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !client) {
    return <ErrorState error={fetchError} onRetry={refetch} title="Client not found" />;
  }

  const projects = Array.isArray(projectsData) ? projectsData as Project[] : projectsData?.data || client.recentProjects || client.projects || [];
  const invoices: Invoice[] = Array.isArray(invoicesData) ? invoicesData : invoicesData?.data || [];
  const currency = activeOrg?.currency || 'USD';
  const isJoined = Boolean(
    client.userId || client.hasPortalAccess || client.portalUser || client.portalStatus === 'ACTIVE'
  );

  const totalBilled = client.summary?.totalBilled ?? invoices.reduce((acc, inv) => acc + (Number(inv.total) || 0), 0);
  const projectCount = projectsData?.pagination?.total ?? projects.length;
  const invoiceCount = invoicesData?.pagination?.total ?? invoices.length;

  const initials = client.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6 pb-10 animate-in fade-in duration-300 motion-reduce:animate-none">
      {/* 1. Top Navigation & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/clients"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-600 transition-all shadow-sm self-start cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-blue-600" />
          <span>Back to Clients</span>
        </Link>

        {currentRole === 'OWNER' && (
          <div className="flex flex-wrap items-center gap-2.5">
            {isJoined ? (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                <MailCheck className="w-4 h-4 text-emerald-600" />
                <span>Portal Active</span>
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Send className="w-4 h-4 text-blue-600" />}
                onClick={() => portalInviteMutation.mutate()}
                isLoading={portalInviteMutation.isPending}
                disabled={!client.email}
                title={!client.email ? 'No email address provided. Update client with an email to invite to portal.' : 'Invite client to portal'}
                className="bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Invite to Portal
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Edit2 className="w-4 h-4 text-blue-600" />}
              onClick={() => setIsEditModalOpen(true)}
              className="cursor-pointer font-bold"
            >
              Edit Client
            </Button>

            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="w-4 h-4" />}
              onClick={() => setIsDeleteDialogOpen(true)}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-md shadow-rose-600/20 cursor-pointer"
            >
              {client.status === 'ARCHIVED' ? 'Delete Permanently' : 'Archive Client'}
            </Button>
          </div>
        )}
      </div>

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#070F2B] via-[#15183F] to-[#1B1A55] p-6 sm:p-8 text-white">
        <div aria-hidden="true" className="absolute -right-20 -top-40 h-96 w-96 rounded-full border-[48px] border-white/[0.025] pointer-events-none" />
        <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-7">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0"><div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#535C91]/60 border border-[#9290C3]/30 flex items-center justify-center shrink-0 text-2xl font-bold">{initials}</div>
            <div className="min-w-0"><div className="flex items-center flex-wrap gap-3"><h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight break-words">{client.name}</h1><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold border ${client.status === 'ACTIVE' ? 'bg-emerald-400/10 border-emerald-400/20 text-emerald-200' : 'bg-white/5 border-white/15 text-slate-300'}`}>{client.status === 'ACTIVE' ? 'Active client' : 'Archived client'}</span></div>
              <p className="flex items-center gap-2 text-sm text-indigo-200 mt-2"><Building className="w-4 h-4 shrink-0" /><span className="break-words">{client.company || 'Individual client'}</span></p>
              <p className="text-xs text-slate-400 mt-2">Client since {formatDate(client.createdAt)}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 xl:min-w-[340px]">
            {[{ label: 'Projects', value: projectCount }, { label: 'Invoices', value: invoiceCount }, { label: 'Total billed', value: formatMoney(totalBilled, currency) }].map(m => <div key={m.label} className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wider text-[#A8ADD2]">{m.label}</span><span className="block text-lg sm:text-xl font-bold mt-2 tracking-tight break-words">{m.value}</span></div>)}
          </div>
        </div>
      </section>

      {/* 3. Contact & Billing Information Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Email Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Contact Email
              </span>
              {client.email ? (
                <a
                  href={`mailto:${client.email}`}
                  className="text-sm font-semibold text-slate-800 hover:text-[#535C91] transition break-all block mt-1"
                  title={client.email}
                >
                  {client.email}
                </a>
              ) : (
                <span className="text-sm font-semibold text-slate-400 italic">
                  No email provided
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Phone Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#535C91] shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Phone Number
              </span>
              {client.phone ? <a href={`tel:${client.phone}`} className="text-sm font-semibold text-slate-800 hover:text-[#535C91] break-all block mt-1">{client.phone}</a> : <span className="text-sm text-slate-400 block mt-1">Not provided</span>}
            </div>
          </div>
        </div>

        {/* Address Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Billing Address
              </span>
              <span className="text-sm font-semibold text-slate-800 block whitespace-pre-wrap break-words mt-1" title={client.address || ''}>
                {client.address || 'Not provided'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Internal Notes (if any) */}
      {client.notes && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-md shadow-slate-200/80 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <StickyNote className="w-4 h-4 text-[#535C91]" />
            <span>Internal Client Notes</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-xl p-4 whitespace-pre-wrap">
            {client.notes}
          </p>
        </div>
      )}

      {/* 4. Client projects Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Client projects</h2>
              <p className="text-xs text-slate-500">Projects and delivery status for {client.name}</p>
            </div>
          </div>
          <Link to="/projects">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4 text-blue-600" />}
              className="cursor-pointer font-bold shadow-sm"
            >
              Add Project
            </Button>
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
            <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No projects associated yet</p>
            <p className="text-xs text-slate-400">Create a new project and assign it to this client.</p>
          </div>
        ) : (
          <Table className="min-w-[600px]">
            <TableHeader className="bg-blue-50 text-[#535C91] border-b border-blue-100 shadow-none">
              <TableRow>
                <TableHead className="text-[#535C91] text-[10px]">Project Name</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Status</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Budget</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Created Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((proj: any) => (
                <TableRow key={proj.id}>
                  <TableCell>
                    <Link
                      to={`/projects/${proj.id}`}
                      className="font-bold text-slate-900 hover:text-blue-600 transition flex items-center gap-2"
                    >
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      <span>{proj.name}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <ProjectStatusBadge status={proj.status} />
                  </TableCell>
                  <TableCell className="font-bold text-slate-800">
                    {proj.budget ? formatMoney(proj.budget, currency) : '—'}
                  </TableCell>
                  <TableCell className="text-slate-500 text-xs">{formatDate(proj.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* 5. Associated Invoices Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#535C91] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Client invoices</h2>
              <p className="text-xs text-slate-500">Recent billing records for {client.name}</p>
            </div>
          </div>
          <Link to="/invoices/new">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4 text-[#535C91]" />}
              className="cursor-pointer font-bold shadow-sm"
            >
              Create Invoice
            </Button>
          </Link>
        </div>

        {invoices.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No invoices issued yet</p>
            <p className="text-xs text-slate-400">Issue an invoice to request payments from this client.</p>
          </div>
        ) : (
          <Table className="min-w-[600px]">
            <TableHeader className="bg-blue-50 text-[#535C91] border-b border-blue-100 shadow-none">
              <TableRow>
                <TableHead className="text-[#535C91] text-[10px]">Invoice #</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Status</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Due Date</TableHead>
                <TableHead className="text-[#535C91] text-[10px]">Total Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell>
                    <Link
                      to={`/invoices/${inv.id}`}
                      className="font-bold text-slate-900 hover:text-blue-600 transition flex items-center gap-2"
                    >
                      <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                      <span>{inv.number}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <InvoiceStatusBadge status={inv.status} />
                  </TableCell>
                  <TableCell className="text-slate-500 text-xs">{formatDate(inv.dueDate)}</TableCell>
                  <TableCell className="font-black text-slate-900">
                    {formatMoney(inv.total, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Edit Modal */}
      <ClientFormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        clientToEdit={client}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['client', id] });
          queryClient.removeQueries({ queryKey: ['clients'] });
          queryClient.invalidateQueries({ queryKey: ['clients'] });
        }}
      />

      {/* Confirm Archive / Delete Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title={
          client.status === 'ARCHIVED'
            ? 'Permanently Delete Client'
            : 'Archive Client'
        }
        description={
          client.status === 'ARCHIVED'
            ? 'Warning: This action is permanent and irreversible.'
            : 'Move client to the Archived clients list.'
        }
        message={
          client.status === 'ARCHIVED'
            ? `Are you sure you want to permanently delete "${client.name}"? This action cannot be undone and will completely remove the client record.`
            : `Are you sure you want to archive "${client.name}"? This client will be moved to the Archived list.`
        }
        confirmLabel={
          client.status === 'ARCHIVED'
            ? 'Delete Permanently'
            : 'Archive Client'
        }
        isDestructive={true}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};

export default ClientDetailPage;
