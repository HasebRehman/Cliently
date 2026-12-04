import React, { useState, useLayoutEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { Project, ProjectStatus } from '../../types/project.js';
import { Invoice } from '../../types/invoice.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { StyledDropdown } from '../../components/ui/StyledDropdown.js';
import { Button } from '../../components/ui/Button.js';
import { ProjectStatusBadge, InvoiceStatusBadge } from '../../components/ui/Badge.js';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/Table.js';
import { CardSkeleton } from '../../components/ui/Skeleton.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.js';
import { ProjectFormModal } from './ProjectFormModal.js';
import { ProjectFilesSection } from '../../components/projects/ProjectFilesSection.js';
import { ProjectTeamSection } from '../../components/projects/ProjectTeamSection.js';
import { ProjectMilestonesSection } from '../../components/projects/ProjectMilestonesSection.js';
import { ProjectTasksSection } from '../../components/projects/ProjectTasksSection.js';
import { ProjectMeetingsSection } from '../../components/projects/ProjectMeetingsSection.js';
import { formatDate, formatMoney, getFriendlyErrorMessage, cn } from '../../lib/utils.js';
import {
  ArrowLeft,
  Calendar,
  DollarSign,
  Building,
  Edit2,
  Trash2,
  FileText,
  Plus,
  Zap,
  Milestone,
} from 'lucide-react';

export const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [id]);
  const navigate = useNavigate();
  const { currentRole, activeOrg } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const isOwner = currentRole === 'OWNER';
  const isMember = currentRole === 'MEMBER';

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  // Fetch project details
  const {
    data: project,
    isLoading,
    isError,
    error: fetchError,
    refetch,
  } = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.get<Project>(`/projects/${id}`),
    enabled: Boolean(id),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Fetch project invoices (Only for Owner and Client; Members do not see Invoices)
  const { data: invoicesData } = useQuery({
    queryKey: ['invoices', { projectId: id }],
    queryFn: () => api.get<{ data: Invoice[] }>(`/invoices?projectId=${id}&limit=50`),
    enabled: Boolean(id) && !isMember,
  });

  const invoiceListRef = useRef<HTMLDivElement>(null);
  const [invoiceListHeight, setInvoiceListHeight] = useState<number>();
  useLayoutEffect(() => {
    const list = invoiceListRef.current;
    const rows = list ? Array.from(list.querySelectorAll('tbody tr')).slice(0, 3) : [];
    const header = list?.querySelector('thead');
    if (!list || !header || (invoicesData?.data?.length || 0) <= 3) {
      setInvoiceListHeight(undefined);
      return;
    }
    const measure = () => {
      const height = header.getBoundingClientRect().height + rows.reduce((total, row) => total + row.getBoundingClientRect().height, 0);
      if (height > 0) setInvoiceListHeight(Math.ceil(height) + 2);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    [header, ...rows].forEach(row => observer?.observe(row));
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [invoicesData, isLoading]);

  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/projects/${id}`),
    onSuccess: () => {
      success('Project deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/projects');
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (newStatus: ProjectStatus) =>
      api.patch(`/projects/${id}`, { status: newStatus }),
    onSuccess: () => {
      success('Project status updated');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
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

  if (isError || !project) {
    return <ErrorState error={fetchError} onRetry={refetch} title="Project not found" />;
  }

  const invoices = invoicesData?.data || [];
  const currency = activeOrg?.currency || 'USD';
  const isMilestone = project.billingType === 'MILESTONE_BASED';

  return (
    <div className="space-y-6 pb-4">
      {/* Back and Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/projects"
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-indigo-200 hover:text-[#535C91] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Projects
        </Link>

        {/* Action Toolbar: Strictly Owner Only */}
        {isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <StyledDropdown label="Project status" value={project.status}
                onChange={(value) => updateStatusMutation.mutate(value as ProjectStatus)}
                disabled={updateStatusMutation.isPending} portal
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'ON_HOLD', label: 'On hold' },
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]} />
            </div>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Edit2 className="w-4 h-4" />}
              onClick={() => setIsEditModalOpen(true)}
            >
              Edit
            </Button>

            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="w-4 h-4" />}
              onClick={() => setIsDeleteDialogOpen(true)}
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      {/* 1. Project Overview Card */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        <div className="relative px-6 py-8 sm:px-8 sm:py-10 bg-gradient-to-br from-[#070F2B] via-[#121637] to-[#1B1A55] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-heading break-words">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
              <span
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border',
                  isMilestone
                    ? 'bg-[#1B1A55] text-purple-300 border-purple-500/30'
                    : 'bg-[#1B1A55] text-blue-300 border-blue-500/30'
                )}
              >
                {isMilestone ? (
                  <>
                    <Milestone className="w-3.5 h-3.5 text-purple-400" />
                    Milestone-Based
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 text-blue-400" />
                    One-Time Project
                  </>
                )}
              </span>
            </div>

            {project.client && (
              <p className="text-sm text-slate-300 mt-4 flex flex-wrap items-center gap-2">
                <Building className="w-4 h-4 text-slate-400" />
                Client:{' '}
                {isOwner ? (
                  <Link
                    to={`/clients/${project.client.id}`}
                    className="text-blue-300 hover:text-white underline-offset-2 hover:underline font-semibold transition-colors"
                  >
                    {project.client.name} {project.client.company ? `(${project.client.company})` : ''}
                  </Link>
                ) : (
                  <span className="text-white font-semibold">
                    {project.client.name} {project.client.company ? `(${project.client.company})` : ''}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="w-fit shrink-0 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-indigo-200">
            <span className="block text-[10px] uppercase tracking-widest mb-1 text-indigo-200/70">Created on</span> <span className="text-white font-semibold">{formatDate(project.createdAt)}</span>
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          <div className={isMember ? 'grid grid-cols-1 gap-4 text-xs' : 'grid grid-cols-1 md:grid-cols-3 gap-4 text-xs'}>
            {!isMember && (
              <>
            <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5">
              <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest block mb-2">
                Project Model
              </span>
              <div className="flex items-center gap-2 text-slate-900 text-sm font-semibold">
                {isMilestone ? (
                  <>
                    <Milestone className="w-4 h-4 text-purple-600" />
                    <span>Milestone Stages</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-blue-600" />
                    <span>Full One-Time Delivery</span>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5">
              <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest block mb-2">
                Project Budget
              </span>
              <div className="flex items-center gap-2 text-slate-900 text-sm font-bold">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span>{project.budget != null ? formatMoney(project.budget, currency) : 'No budget set'}</span>
              </div>
            </div>

              </>
            )}

            <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5">
              <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest block mb-2">
                Target Deadline
              </span>
              <div className="flex items-center gap-2 text-slate-900 text-sm font-semibold">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>{formatDate(project.deadline) || 'No deadline specified'}</span>
              </div>
            </div>
          </div>

          {project.description && (
            <div className="p-5 bg-blue-50/40 rounded-2xl border border-blue-100/70 text-sm">
              <span className="font-bold text-slate-700 block mb-1">Project scope</span>
              <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap break-words">{project.description}</p>
            </div>
          )}
        </div>
      </div>

      {/* 2. Project Documents & Files (PDF & Word files up to 5) */}
      <ProjectFilesSection project={project} />

      {/* 3. Team Members assigned to this project */}
      <ProjectTeamSection project={project} />

      {/* 4. Milestones Section (Only if project is MILESTONE_BASED) */}
      {isMilestone && <ProjectMilestonesSection project={project} />}

      {/* 5. Project Tasks Section */}
      <ProjectTasksSection project={project} />

      {/* 6. Meeting Details (Past and future scheduled meetings) */}
      <ProjectMeetingsSection project={project} />

      {/* 7. Invoices Section (Shown for Owner & Client, Hidden for Member) */}
      {!isMember && (
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <div className="px-5 py-5 sm:px-6 bg-white text-slate-900 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#535C91] shrink-0">
                <FileText className="w-5 h-5 text-[#535C91]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 font-heading">Invoices Billed to this Project</h2>
                <p className="text-xs text-slate-500 mt-0.5">Financial invoices and payment milestones associated with this project.</p>
              </div>
            </div>
            {isOwner && (
              <Link to={`/invoices/new?projectId=${project.id}&clientId=${project.clientId}`}>
                <Button variant="secondary" size="sm" leftIcon={<Plus className="w-4 h-4 text-[#535C91]" />} className="font-bold shadow-sm cursor-pointer">
                  Create Invoice
                </Button>
              </Link>
            )}
          </div>

          <div className="p-6">
            {invoices.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No invoices issued for this project yet.</p>
            ) : (
              <div ref={invoiceListRef} role="region" aria-label="Project invoices" tabIndex={invoices.length > 3 ? 0 : undefined}
                style={{ maxHeight: invoiceListHeight }}
                className="overflow-auto overscroll-contain rounded-2xl border border-slate-200 shadow-sm [&>div]:max-h-none [&>div]:overflow-visible [&>div]:border-0 [&>div]:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#535C91]/40">
                <Table>
                  <TableHeader className="bg-blue-50 text-[#535C91] border-b border-blue-100">
                    <TableRow>
                      <TableHead className="text-[#535C91]">Invoice #</TableHead>
                      <TableHead className="text-[#535C91]">Status</TableHead>
                      <TableHead className="text-[#535C91]">Due Date</TableHead>
                      <TableHead className="text-[#535C91]">Total Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell>
                          <Link
                            to={`/invoices/${inv.id}`}
                            className="font-bold text-blue-600 hover:text-blue-700 hover:underline"
                          >
                            {inv.number}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <InvoiceStatusBadge status={inv.status} />
                        </TableCell>
                        <TableCell className="text-slate-600">{formatDate(inv.dueDate)}</TableCell>
                        <TableCell className="font-bold text-slate-900">
                          {formatMoney(inv.total, inv.organization?.currency || currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal (Owner only) */}
      {isOwner && (
        <ProjectFormModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          projectToEdit={project}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['project', id] });
            queryClient.invalidateQueries({ queryKey: ['projects'] });
          }}
        />
      )}

      {/* Confirm Delete Dialog (Owner only) */}
      {isOwner && (
        <ConfirmDialog
          isOpen={isDeleteDialogOpen}
          onClose={() => setIsDeleteDialogOpen(false)}
          onConfirm={() => deleteMutation.mutate()}
          title="Delete Project?"
          message={`Are you sure you want to delete "${project.name}"? Invoices linked to this project will remain intact.`}
          confirmLabel="Delete Project"
          isDestructive={true}
          isLoading={deleteMutation.isPending}
        />
      )}
    </div>
  );
};
