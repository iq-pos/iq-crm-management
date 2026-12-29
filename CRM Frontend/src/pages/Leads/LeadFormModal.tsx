import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Can } from '../../components/common/Can.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { createLead, updateLead } from '../../services/crm.service.ts';
import {
  LEAD_PRIORITY_OPTIONS,
  LEAD_STATUS_OPTIONS,
  STORE_TYPE_OPTIONS,
  type Lead,
  type RepOption,
} from '../../types/crm.ts';

const leadSchema = z.object({
  projectId: z.string(),
  businessName: z.string().trim().min(2, 'Business name is required').max(180),
  storeType: z.enum(['retail', 'restaurant', 'pharmacy', 'supermarket', 'salon', 'other']),
  outletCount: z.number().int().min(1, 'At least 1 outlet').max(10000),
  contactName: z.string().trim().min(2, 'Contact name is required').max(120),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, {
    message: 'Enter a valid email address',
  }),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  source: z.string().trim().min(1, 'Source is required').max(64),
  status: z.enum(['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']),
  priority: z.enum(['low', 'medium', 'high']),
  estimatedValue: z.number().min(0, 'Value must be 0 or more'),
  notes: z.string().trim().max(5000),
  assignedTo: z.string(),
});

type LeadFormValues = z.infer<typeof leadSchema>;

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

interface LeadFormModalProps {
  isOpen: boolean;
  editingLead: Lead | null;
  reps: RepOption[];
  onClose: () => void;
}

export function LeadFormModal({
  isOpen,
  editingLead,
  reps,
  onClose,
}: LeadFormModalProps) {
  const isEditing = editingLead !== null;
  const queryClient = useQueryClient();
  const { assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();
  const needsProjectSelect =
    !isEditing && (isSuperAdmin || activeProjectId === 'all' || !activeProjectId);

  const defaultProjectId =
    typeof activeProjectId === 'number'
      ? String(activeProjectId)
      : assignedProjects[0]
        ? String(assignedProjects[0].id)
        : '';

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      projectId: defaultProjectId,
      businessName: '',
      storeType: 'retail',
      outletCount: 1,
      contactName: '',
      phone: '',
      email: '',
      city: '',
      state: '',
      source: 'website',
      status: 'new',
      priority: 'medium',
      estimatedValue: 0,
      notes: '',
      assignedTo: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingLead) {
      reset({
        projectId: editingLead.projectId ? String(editingLead.projectId) : '',
        businessName: editingLead.businessName,
        storeType: editingLead.storeType,
        outletCount: editingLead.outletCount,
        contactName: editingLead.contactName,
        phone: editingLead.phone,
        email: editingLead.email ?? '',
        city: editingLead.city ?? '',
        state: editingLead.state ?? '',
        source: editingLead.source,
        status: editingLead.status,
        priority: editingLead.priority,
        estimatedValue: editingLead.estimatedValue,
        notes: editingLead.notes ?? '',
        assignedTo: editingLead.assignedTo ? String(editingLead.assignedTo) : '',
      });
    } else {
      reset({
        projectId: defaultProjectId,
        businessName: '',
        storeType: 'retail',
        outletCount: 1,
        contactName: '',
        phone: '',
        email: '',
        city: '',
        state: '',
        source: 'website',
        status: 'new',
        priority: 'medium',
        estimatedValue: 0,
        notes: '',
        assignedTo: '',
      });
    }
  }, [isOpen, editingLead, defaultProjectId, reset]);

  const mutation = useMutation({
    mutationFn: (values: LeadFormValues) => {
      const base = {
        businessName: values.businessName,
        storeType: values.storeType,
        outletCount: values.outletCount,
        contactName: values.contactName,
        phone: values.phone,
        email: values.email || null,
        city: values.city || null,
        state: values.state || null,
        source: values.source,
        status: values.status,
        priority: values.priority,
        estimatedValue: values.estimatedValue,
        notes: values.notes || null,
      };
      if (isEditing) {
        return updateLead(editingLead.id, base);
      }
      return createLead({
        ...base,
        projectId: values.projectId ? Number(values.projectId) : undefined,
        assignedTo: values.assignedTo ? Number(values.assignedTo) : undefined,
      });
    },
    onSuccess: (lead) => {
      toast.success(
        isEditing
          ? `Updated lead "${lead.businessName}"`
          : `Created lead "${lead.businessName}"`,
      );
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save lead'));
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Lead' : 'New IQ POS Lead'}
      subtitle="Capture store details, contact information, and expected POS deal value."
      maxWidthClass="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {needsProjectSelect && (
            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>Project *</label>
              <Controller
                control={control}
                name="projectId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Project"
                    required
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable={assignedProjects.length > 5}
                    searchPlaceholder="Search projects..."
                    placeholder="Select project..."
                    options={[
                      { value: '', label: 'Select project...' },
                      ...assignedProjects.map((p) => ({
                        value: String(p.id),
                        label: `${p.code} — ${p.name}`,
                        colorDot: p.color,
                      })),
                    ]}
                  />
                )}
              />
            </div>
          )}

          <div>
            <label className={LABEL_CLASS}>Business name *</label>
            <input {...register('businessName')} className={INPUT_CLASS} placeholder="e.g. Spice Route Bistro" />
            {errors.businessName && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.businessName.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>Contact person *</label>
            <input {...register('contactName')} className={INPUT_CLASS} placeholder="e.g. Arjun Mehta" />
            {errors.contactName && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.contactName.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>Phone *</label>
            <input {...register('phone')} className={INPUT_CLASS} placeholder="+91 98XXX XXXXX" />
            {errors.phone && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.phone.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>Email</label>
            <input {...register('email')} type="email" className={INPUT_CLASS} placeholder="owner@store.com" />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>Store type</label>
            <Controller
              control={control}
              name="storeType"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Store type"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  searchable={STORE_TYPE_OPTIONS.length > 5}
                  options={STORE_TYPE_OPTIONS}
                />
              )}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Outlet count</label>
            <input
              type="number"
              min={1}
              {...register('outletCount', { valueAsNumber: true })}
              className={INPUT_CLASS}
            />
            {errors.outletCount && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.outletCount.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>City</label>
            <input {...register('city')} className={INPUT_CLASS} placeholder="Bengaluru" />
          </div>

          <div>
            <label className={LABEL_CLASS}>State</label>
            <input {...register('state')} className={INPUT_CLASS} placeholder="Karnataka" />
          </div>

          <div>
            <label className={LABEL_CLASS}>Lead source</label>
            <Controller
              control={control}
              name="source"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Lead source"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  searchable
                  searchPlaceholder="Search sources..."
                  options={[
                    { value: 'website', label: 'Website' },
                    { value: 'referral', label: 'Referral' },
                    { value: 'cold_call', label: 'Cold Call' },
                    { value: 'whatsapp', label: 'WhatsApp' },
                    { value: 'instagram', label: 'Instagram / Ads' },
                    { value: 'walk_in', label: 'Walk-in' },
                  ]}
                />
              )}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Estimated value (₹)</label>
            <input
              type="number"
              min={0}
              step="100"
              {...register('estimatedValue', { valueAsNumber: true })}
              className={INPUT_CLASS}
            />
            {errors.estimatedValue && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.estimatedValue.message}</p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>Status</label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Status"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={LEAD_STATUS_OPTIONS.filter(
                    (s) => isEditing || s.value !== 'won',
                  )}
                />
              )}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Priority</label>
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Priority"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={LEAD_PRIORITY_OPTIONS}
                />
              )}
            />
          </div>

          {!isEditing && (
            <Can permission="leads.assign">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Assign sales rep</label>
                <Controller
                  control={control}
                  name="assignedTo"
                  render={({ field }) => (
                    <Dropdown
                      ariaLabel="Assign sales rep"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      searchable={reps.length > 5}
                      searchPlaceholder="Search reps..."
                      options={[
                        { value: '', label: 'Assign to me' },
                        ...reps.map((r) => ({
                          value: String(r.id),
                          label: `${r.fullName} (${r.roleName})`,
                        })),
                      ]}
                    />
                  )}
                />
              </div>
            </Can>
          )}
        </div>

        <div>
          <label className={LABEL_CLASS}>Notes</label>
          <textarea
            {...register('notes')}
            rows={3}
            placeholder="POS hardware needs, KOT/barcode requirements, demo feedback..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending
              ? 'Saving...'
              : isEditing
                ? 'Save Changes'
                : 'Create Lead'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
