import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { createCustomer, updateCustomer } from '../../services/crm.service.ts';
import {
  CUSTOMER_STATUS_OPTIONS,
  STORE_TYPE_OPTIONS,
  type Customer,
  type RepOption,
} from '../../types/crm.ts';

const schema = z.object({
  projectId: z.string(),
  businessName: z.string().trim().min(2, 'Business name is required').max(180),
  storeType: z.enum(['retail', 'restaurant', 'pharmacy', 'supermarket', 'salon', 'other']),
  outletCount: z.number().int().min(1).max(10000),
  contactName: z.string().trim().min(2, 'Contact name is required').max(120),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, {
    message: 'Enter a valid email address',
  }),
  billingAddress: z.string().trim().max(255),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  taxId: z.string().trim().max(64),
  posPlan: z.string().trim().max(100),
  status: z.enum(['active', 'inactive', 'churned']),
  accountOwnerId: z.string(),
});

type FormValues = z.infer<typeof schema>;

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

interface CustomerFormModalProps {
  isOpen: boolean;
  editingCustomer: Customer | null;
  reps: RepOption[];
  onClose: () => void;
}

export function CustomerFormModal({
  isOpen,
  editingCustomer,
  reps,
  onClose,
}: CustomerFormModalProps) {
  const isEditing = editingCustomer !== null;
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
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      projectId: defaultProjectId,
      businessName: '',
      storeType: 'retail',
      outletCount: 1,
      contactName: '',
      phone: '',
      email: '',
      billingAddress: '',
      city: '',
      state: '',
      taxId: '',
      posPlan: 'IQ POS Standard',
      status: 'active',
      accountOwnerId: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingCustomer) {
      reset({
        projectId: editingCustomer.projectId ? String(editingCustomer.projectId) : '',
        businessName: editingCustomer.businessName,
        storeType: editingCustomer.storeType,
        outletCount: editingCustomer.outletCount,
        contactName: editingCustomer.contactName,
        phone: editingCustomer.phone,
        email: editingCustomer.email ?? '',
        billingAddress: editingCustomer.billingAddress ?? '',
        city: editingCustomer.city ?? '',
        state: editingCustomer.state ?? '',
        taxId: editingCustomer.taxId ?? '',
        posPlan: editingCustomer.posPlan ?? '',
        status: editingCustomer.status,
        accountOwnerId: editingCustomer.accountOwnerId
          ? String(editingCustomer.accountOwnerId)
          : '',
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
        billingAddress: '',
        city: '',
        state: '',
        taxId: '',
        posPlan: 'IQ POS Standard',
        status: 'active',
        accountOwnerId: '',
      });
    }
  }, [isOpen, editingCustomer, defaultProjectId, reset]);

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        businessName: v.businessName,
        storeType: v.storeType,
        outletCount: v.outletCount,
        contactName: v.contactName,
        phone: v.phone,
        email: v.email || null,
        billingAddress: v.billingAddress || null,
        city: v.city || null,
        state: v.state || null,
        taxId: v.taxId || null,
        posPlan: v.posPlan || null,
        status: v.status,
      };
      if (isEditing) {
        return updateCustomer(editingCustomer.id, payload);
      }
      return createCustomer({
        ...payload,
        projectId: v.projectId ? Number(v.projectId) : undefined,
        accountOwnerId: v.accountOwnerId ? Number(v.accountOwnerId) : undefined,
      });
    },
    onSuccess: (saved) => {
      toast.success(
        isEditing
          ? `Updated customer "${saved.businessName}"`
          : `Created customer "${saved.businessName}"`,
      );
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      void queryClient.invalidateQueries({ queryKey: ['customer-detail', saved.id] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save customer'));
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Customer' : 'Add Customer'}
      subtitle="Manage billing profile, POS plan, and account details."
      maxWidthClass="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit((v) => mutation.mutate(v))}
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
            <input {...register('businessName')} className={INPUT_CLASS} />
            {errors.businessName && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.businessName.message}</p>
            )}
          </div>
          <div>
            <label className={LABEL_CLASS}>Contact person *</label>
            <input {...register('contactName')} className={INPUT_CLASS} />
            {errors.contactName && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.contactName.message}</p>
            )}
          </div>
          <div>
            <label className={LABEL_CLASS}>Phone *</label>
            <input {...register('phone')} className={INPUT_CLASS} />
            {errors.phone && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.phone.message}</p>
            )}
          </div>
          <div>
            <label className={LABEL_CLASS}>Email</label>
            <input {...register('email')} type="email" className={INPUT_CLASS} />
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
          </div>
          <div>
            <label className={LABEL_CLASS}>POS plan</label>
            <input {...register('posPlan')} className={INPUT_CLASS} placeholder="IQ POS Pro Annual" />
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
                  options={CUSTOMER_STATUS_OPTIONS}
                />
              )}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>City</label>
            <input {...register('city')} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>State</label>
            <input {...register('state')} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Billing address</label>
            <input {...register('billingAddress')} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>GST / Tax ID</label>
            <input {...register('taxId')} className={INPUT_CLASS} />
          </div>
          {!isEditing && reps.length > 0 && (
            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>Account owner</label>
              <Controller
                control={control}
                name="accountOwnerId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Account owner"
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
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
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
                : 'Add Customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
