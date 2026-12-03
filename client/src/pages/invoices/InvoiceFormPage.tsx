import React, { useEffect, useMemo } from 'react';
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Input } from '../../components/ui/Input.js';
import { Textarea } from '../../components/ui/Textarea.js';
import { StyledDropdown } from '../../components/ui/StyledDropdown.js';
import { DatePicker } from '../../components/ui/DatePicker.js';
import { Button } from '../../components/ui/Button.js';
import { Invoice } from '../../types/invoice.js';
import { Client } from '../../types/client.js';
import { Project } from '../../types/project.js';
import { OrgSettings } from '../../types/member.js';
import { calculateLiveInvoiceTotals } from '../../lib/invoiceCalculator.js';
import { formatMoney, getFriendlyErrorMessage } from '../../lib/utils.js';
import {
  ArrowLeft,
  Plus,
  Trash2,
  FileText,
  Calculator,
} from 'lucide-react';

const invoiceItemSchema = z.object({
  description: z.string().min(1, 'Item description is required').max(255).trim(),
  qty: z.coerce.number().positive('Qty must be > 0').max(1000000),
  rate: z.coerce.number().min(0, 'Rate cannot be negative').max(1000000000),
});

const invoiceFormSchema = z
  .object({
    clientId: z.string().min(1, 'Client is required'),
    projectId: z.string().optional().nullable(),
    issueDate: z.string().min(1, 'Issue date is required'),
    dueDate: z.string().min(1, 'Due date is required'),
    items: z.array(invoiceItemSchema).min(1, 'At least one line item is required').max(100),
    discount: z.coerce.number().min(0, 'Discount cannot be negative').default(0).optional().nullable(),
    notes: z.string().max(2000).trim().optional().nullable(),
    terms: z.string().max(2000).trim().optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.issueDate && data.dueDate) {
        return new Date(data.dueDate) >= new Date(data.issueDate);
      }
      return true;
    },
    {
      message: 'Due date must be on or after issue date',
      path: ['dueDate'],
    }
  );

type InvoiceFormData = z.infer<typeof invoiceFormSchema>;

export const InvoiceFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeOrg } = useAuth();
  const { success, error } = useToast();

  const defaultClientId = searchParams.get('clientId') || '';
  const defaultProjectId = searchParams.get('projectId') || '';

  // Fetch current org for tax rate & currency
  const { data: orgSettings } = useQuery({
    queryKey: ['organization', 'current'],
    queryFn: () => api.get<OrgSettings>('/organizations/current'),
  });

  // Fetch invoice details if editing
  const { data: existingInvoice, isLoading: isLoadingInvoice } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api.get<Invoice>(`/invoices/${id}`),
    enabled: isEditing,
  });

  // Fetch clients for selector
  const { data: clientsData } = useQuery({
    queryKey: ['clients', { limit: 100 }],
    queryFn: () => api.get<{ data: Client[] }>('/clients?limit=100'),
  });

  const todayStr = new Date().toISOString().split('T')[0];
  const due30Str = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      clientId: defaultClientId,
      projectId: defaultProjectId || null,
      issueDate: todayStr,
      dueDate: due30Str,
      items: [{ description: '', qty: 1, rate: 0 }],
      discount: 0,
      notes: '',
      terms: 'Payment due within 30 days of issue date.',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const watchedClientId = watch('clientId');
  const watchedProjectId = watch('projectId');

  // Fetch projects filtered by selected client
  const { data: clientProjectsData } = useQuery({
    queryKey: ['projects', { clientId: watchedClientId }],
    queryFn: () => api.get<{ data: Project[] }>(`/projects?clientId=${watchedClientId}&limit=100`),
    enabled: Boolean(watchedClientId),
  });

  const selectedProject = useMemo(() => {
    return (clientProjectsData?.data || []).find((p) => p.id === watchedProjectId);
  }, [clientProjectsData, watchedProjectId]);

  const hasAutofilledRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!isEditing && selectedProject) {
      const currentItems = getValues('items') || [];
      const isFirstItemAutoOrEmpty =
        currentItems.length === 1 &&
        (!currentItems[0].description ||
          currentItems[0].description.trim() === '' ||
          currentItems[0].description.endsWith(' - Project Deliverables'));

      if (isFirstItemAutoOrEmpty && selectedProject.budget) {
        setValue('items.0.description', `${selectedProject.name} - Project Deliverables`);
        setValue('items.0.qty', 1);
        setValue('items.0.rate', Number(selectedProject.budget));
      }

      // Automatically sync Due Date & Issue Date with Project
      if (selectedProject.deadline) {
        const formattedDeadline = selectedProject.deadline.split('T')[0];
        if (hasAutofilledRef.current !== selectedProject.id || getValues('dueDate') === due30Str) {
          setValue('dueDate', formattedDeadline);
        }

        if (selectedProject.createdAt) {
          const formattedCreatedAt = selectedProject.createdAt.split('T')[0];
          if (hasAutofilledRef.current !== selectedProject.id || getValues('issueDate') === todayStr) {
            if (new Date(formattedCreatedAt) <= new Date(formattedDeadline)) {
              setValue('issueDate', formattedCreatedAt);
            } else {
              setValue('issueDate', formattedDeadline);
            }
          }
        }
      } else if (
        selectedProject.createdAt &&
        (hasAutofilledRef.current !== selectedProject.id || getValues('issueDate') === todayStr)
      ) {
        setValue('issueDate', selectedProject.createdAt.split('T')[0]);
      }

      hasAutofilledRef.current = selectedProject.id;
    }
  }, [selectedProject, isEditing, getValues, setValue, due30Str, todayStr]);

  const handleApplyProjectBudget = () => {
    if (!selectedProject) return;
    if (selectedProject.budget) {
      setValue('items.0.description', `${selectedProject.name} - Project Deliverables`);
      setValue('items.0.qty', 1);
      setValue('items.0.rate', Number(selectedProject.budget));
    }
    if (selectedProject.deadline) {
      const formattedDeadline = selectedProject.deadline.split('T')[0];
      setValue('dueDate', formattedDeadline);
      if (selectedProject.createdAt) {
        const formattedCreatedAt = selectedProject.createdAt.split('T')[0];
        if (new Date(formattedCreatedAt) <= new Date(formattedDeadline)) {
          setValue('issueDate', formattedCreatedAt);
        } else {
          setValue('issueDate', formattedDeadline);
        }
      }
    }
  };

  useEffect(() => {
    if (existingInvoice) {
      reset({
        clientId: existingInvoice.clientId || existingInvoice.client?.id || '',
        projectId: existingInvoice.projectId || existingInvoice.project?.id || null,
        issueDate: existingInvoice.issueDate ? existingInvoice.issueDate.split('T')[0] : todayStr,
        dueDate: existingInvoice.dueDate ? existingInvoice.dueDate.split('T')[0] : due30Str,
        items: existingInvoice.items.map((it) => ({
          description: it.description,
          qty: Number(it.qty),
          rate: Number(it.rate),
        })),
        discount: existingInvoice.discount ? Number(existingInvoice.discount) : 0,
        notes: existingInvoice.notes || '',
        terms: existingInvoice.terms || '',
      });
    }
  }, [existingInvoice, reset, todayStr, due30Str]);

  // Live Decimal.js Estimation calculation
  const watchedItems = useWatch({ control, name: 'items' }) || [];
  const watchedDiscount = useWatch({ control, name: 'discount' });
  const taxRate = orgSettings?.defaultTaxRate !== undefined ? orgSettings.defaultTaxRate : (activeOrg ? 0 : 0);

  const liveTotals = useMemo(() => {
    return calculateLiveInvoiceTotals({
      items: watchedItems,
      discount: watchedDiscount,
      taxRate: taxRate,
    });
  }, [watchedItems, watchedDiscount, taxRate]);

  const currency = orgSettings?.currency || activeOrg?.currency || 'USD';

  const mutation = useMutation({
    mutationFn: (data: InvoiceFormData) => {
      const payload = {
        ...data,
        issueDate: new Date(data.issueDate).toISOString(),
        dueDate: new Date(data.dueDate).toISOString(),
        projectId: data.projectId || null,
      };

      if (isEditing && id) {
        return api.patch<Invoice>(`/invoices/${id}`, payload);
      }
      return api.post<Invoice>('/invoices', payload);
    },
    onSuccess: (savedInvoice) => {
      success(isEditing ? 'Invoice updated successfully' : 'Invoice created successfully');
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['organization', 'current'] });
      navigate(`/invoices/${savedInvoice.id}`);
    },
    onError: (err) => {
      error(getFriendlyErrorMessage(err));
    },
  });

  const onSubmit = (data: InvoiceFormData) => {
    mutation.mutate(data);
  };

  if (isEditing && isLoadingInvoice) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading invoice details...</div>;
  }

  const clients = [...(clientsData?.data || [])];
  if (existingInvoice?.client && !clients.some((client) => client.id === existingInvoice.client?.id)) {
    clients.push(existingInvoice.client as Client);
  }
  const clientOptions = clients.map((client) => ({
    value: client.id,
    label: `${client.name}${client.company ? ` (${client.company})` : ''}`,
  }));
  const projects = [...(clientProjectsData?.data || [])];
  const savedClientId = existingInvoice?.clientId || existingInvoice?.client?.id;
  if (existingInvoice?.project && watchedClientId === savedClientId && !projects.some((project) => project.id === existingInvoice.project?.id)) {
    projects.push(existingInvoice.project as Project);
  }
  const projectOptions = projects.map((project) => ({ value: project.id, label: project.name }));

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="space-y-4">
        <Link to={isEditing ? `/invoices/${id}` : '/invoices'} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition">
          <ArrowLeft className="w-4 h-4" />{isEditing ? 'Back to Invoice' : 'Back to Invoices'}
        </Link>
        <div className="rounded-2xl bg-[#070F2B] border border-[#1B1A55] p-6 sm:p-8 text-white shadow-sm flex items-start gap-4">
          <div className="rounded-xl bg-[#1B1A55] border border-[#535C91]/40 p-3"><FileText className="w-6 h-6 text-[#9290C3]" /></div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">{isEditing ? `Edit Invoice ${existingInvoice?.number || ''}` : 'Create New Invoice'}</h1>
            <p className="mt-2 text-sm text-slate-300">Choose a client, add your services, and review the total before saving.</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Invoice Metadata Box */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            General Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">Select Client <span className="text-rose-500">*</span></label>
              <Controller name="clientId" control={control} render={({ field }) => (
                <StyledDropdown label="Select Client" value={field.value} disabled={mutation.isPending} onChange={(value) => { field.onChange(value); setValue('projectId', null, { shouldDirty: true }); }} options={[{ value: '', label: 'Choose a client...' }, ...clientOptions]} />
              )} />
              {errors.clientId && <p role="alert" className="text-xs text-rose-500">{errors.clientId.message}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">Linked Project <span className="text-slate-400 font-medium">(optional)</span></label>
              <Controller name="projectId" control={control} render={({ field }) => (
                <StyledDropdown label="Linked Project" value={field.value || ''} onChange={field.onChange} disabled={!watchedClientId || mutation.isPending} options={[{ value: '', label: 'None / Standalone' }, ...projectOptions]} />
              )} />
              {!watchedClientId && <p className="text-[11px] text-slate-500">Choose a client to see their projects.</p>}
              {errors.projectId && <p role="alert" className="text-xs text-rose-500">{errors.projectId.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Controller name="issueDate" control={control} render={({ field }) => <DatePicker label="Issue Date" required value={field.value} onChange={field.onChange} error={errors.issueDate?.message} disabled={mutation.isPending} />} />
            <div>
              <Controller name="dueDate" control={control} render={({ field }) => <DatePicker label="Due Date" required value={field.value} onChange={field.onChange} error={errors.dueDate?.message} disabled={mutation.isPending} />} />
              {selectedProject?.deadline && (
                <p className="text-[11px] text-[#535C91] font-semibold mt-1">
                  Synced with project deadline
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Line Items Section */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm font-bold text-slate-900">Line Items</h2>
              {selectedProject?.budget && (
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                  Project Budget: {formatMoney(Number(selectedProject.budget), currency)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {selectedProject?.budget && (
                <button
                  type="button"
                  onClick={handleApplyProjectBudget}
                  className="text-xs font-bold text-[#535C91] hover:text-[#070F2B] bg-[#535C91]/10 hover:bg-[#535C91]/20 border border-[#535C91]/20 px-2.5 py-1.5 rounded-xl transition cursor-pointer"
                  title="Auto-fill first line item with the project's total budget"
                >
                  Use Project Budget
                </button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={fields.length >= 100 || mutation.isPending}
                onClick={() => append({ description: '', qty: 1, rate: 0 })}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Item
              </Button>
            </div>
          </div>

          {errors.items?.message && (
            <p className="text-xs text-rose-500 font-medium">{errors.items.message}</p>
          )}

          <div className="space-y-3">
            {fields.map((field, index) => {
              const itemTotal = liveTotals.items[index]?.amountFormatted || '0.00';

              return (
                <div
                  key={field.id}
                  className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200"
                >
                  <div className="flex-1 w-full">
                    <Input
                      label="Description"
                      placeholder="Service / Deliverable description..."
                      error={errors.items?.[index]?.description?.message}
                      {...register(`items.${index}.description`)}
                    />
                  </div>

                  <div className="w-full sm:w-28">
                    <Input
                      type="number"
                      step="0.001"
                      min="0.001"
                      label="Quantity"
                      placeholder="Qty"
                      error={errors.items?.[index]?.qty?.message}
                      {...register(`items.${index}.qty`)}
                    />
                  </div>

                  <div className="w-full sm:w-32">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      label={`Rate (${currency})`}
                      placeholder="0.00"
                      error={errors.items?.[index]?.rate?.message}
                      {...register(`items.${index}.rate`)}
                    />
                  </div>

                  <div className="w-full sm:w-28 text-right font-bold text-sm text-slate-900 self-center">
                    <span className="block text-xs text-slate-500 font-medium mb-2">Amount</span>
                    {formatMoney(Number(itemTotal.replace(/,/g, '')), currency)}
                  </div>

                  <div className="shrink-0 self-center">
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => {
                        if (fields.length > 1) remove(index);
                      }}
                      disabled={fields.length <= 1 || mutation.isPending}
                      className="p-2 text-slate-400 hover:text-rose-500 disabled:opacity-30 disabled:cursor-not-allowed transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Financial Calculation & Live Estimate Box */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Notes & Terms */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <Textarea
              label="Notes to Client"
              placeholder="Thank you for your business..."
              rows={3}
              error={errors.notes?.message}
              {...register('notes')}
            />

            <Textarea
              label="Terms & Conditions"
              placeholder="Payment terms, bank details, wire instructions..."
              rows={3}
              error={errors.terms?.message}
              {...register('terms')}
            />
          </div>

          {/* Live Preview / Estimate Summary */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Invoice Summary</h3>
                </div>
                <span className="text-[11px] text-orange-700 font-bold px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200">
                  Draft estimate
                </span>
              </div>

              <div className="space-y-3 py-4 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-bold text-slate-800">{formatMoney(liveTotals.subtotal, currency)}</span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Discount:</span>
                  <div className="w-32">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      error={errors.discount?.message}
                      {...register('discount')}
                    />
                  </div>
                </div>

                {taxRate > 0 && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Tax Rate:</span>
                      <span className="text-slate-500 font-medium">{taxRate}% (Org Default)</span>
                    </div>

                    <div className="flex justify-between text-slate-600">
                      <span>Tax Amount:</span>
                      <span className="font-bold text-slate-800">{formatMoney(liveTotals.tax, currency)}</span>
                    </div>
                  </>
                )}

                <div className="pt-3 border-t border-slate-100 flex justify-between items-center text-sm font-bold text-slate-900">
                  <span>Estimated Total:</span>
                  <span className="text-lg text-blue-600 font-black">{formatMoney(liveTotals.total, currency)}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <Link to="/invoices">
                <Button variant="secondary" disabled={mutation.isPending}>
                  Cancel
                </Button>
              </Link>
              <Button type="submit" variant="primary" isLoading={mutation.isPending}>
                {isEditing ? 'Save Invoice Changes' : 'Create Invoice'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
