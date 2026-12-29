import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { fetchCustomers, fetchLeads } from '../../services/crm.service.ts';
import {
  createQuotation,
  fetchDeals,
  fetchQuotationDetail,
  updateQuotation,
} from '../../services/operations.service.ts';
import { formatCurrency } from '../../types/crm.ts';
import {
  ITEM_CATEGORY_OPTIONS,
  QUOTATION_STATUS_OPTIONS,
} from '../../types/operations.ts';

const itemSchema = z.object({
  itemName: z.string().trim().min(2, 'Item name required').max(180),
  category: z.enum(['hardware', 'software', 'amc', 'setup', 'other']),
  quantity: z.number().positive('Qty > 0').max(100000),
  unitPrice: z.number().min(0, 'Price >= 0').max(99999999),
});

const schema = z.object({
  projectId: z.string(),
  leadId: z.string(),
  customerId: z.string(),
  dealId: z.string(),
  discountAmount: z.number().min(0),
  taxRate: z.number().min(0).max(100),
  status: z.enum(['draft', 'sent', 'accepted', 'rejected', 'expired']),
  validUntil: z.string(),
  terms: z.string().trim().max(4000),
  items: z.array(itemSchema).min(1, 'Add at least one item'),
});

type FormValues = z.infer<typeof schema>;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

interface QuotationBuilderModalProps {
  isOpen: boolean;
  editingQuotationId: number | null;
  onClose: () => void;
}

export function QuotationBuilderModal({
  isOpen,
  editingQuotationId,
  onClose,
}: QuotationBuilderModalProps) {
  const isEditing = editingQuotationId !== null;
  const queryClient = useQueryClient();
  const { assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();
  const defaultProjectId =
    typeof activeProjectId === 'number'
      ? String(activeProjectId)
      : assignedProjects[0]
        ? String(assignedProjects[0].id)
        : '';

  const detailQuery = useQuery({
    queryKey: ['quotation-detail', editingQuotationId],
    queryFn: () => fetchQuotationDetail(editingQuotationId!),
    enabled: isOpen && isEditing,
  });

  const leadsQuery = useQuery({
    queryKey: ['leads-options'],
    queryFn: () => fetchLeads({ page: 1, limit: 100 }),
    enabled: isOpen,
  });
  const customersQuery = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => fetchCustomers({ page: 1, limit: 100 }),
    enabled: isOpen,
  });
  const dealsQuery = useQuery({
    queryKey: ['deals-options'],
    queryFn: () => fetchDeals({ page: 1, limit: 100 }),
    enabled: isOpen,
  });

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
      leadId: '',
      customerId: '',
      dealId: '',
      discountAmount: 0,
      taxRate: 18,
      status: 'draft',
      validUntil: '',
      terms: '50% advance, balance on installation. 1-year hardware warranty included.',
      items: [
        {
          itemName: 'IQ POS Cloud License (Annual)',
          category: 'software',
          quantity: 1,
          unitPrice: 18000,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  useEffect(() => {
    if (!isOpen) return;
    if (!isEditing) {
      reset({
        projectId: defaultProjectId,
        leadId: '',
        customerId: '',
        dealId: '',
        discountAmount: 0,
        taxRate: 18,
        status: 'draft',
        validUntil: '',
        terms: '50% advance, balance on installation. 1-year hardware warranty included.',
        items: [
          {
            itemName: 'IQ POS Cloud License (Annual)',
            category: 'software',
            quantity: 1,
            unitPrice: 18000,
          },
        ],
      });
    } else if (detailQuery.data) {
      const q = detailQuery.data;
      reset({
        projectId: q.projectId ? String(q.projectId) : '',
        leadId: q.leadId ? String(q.leadId) : '',
        customerId: q.customerId ? String(q.customerId) : '',
        dealId: q.dealId ? String(q.dealId) : '',
        discountAmount: q.discountAmount,
        taxRate: q.taxRate,
        status: q.status,
        validUntil: q.validUntil ?? '',
        terms: q.terms ?? '',
        items: q.items.map((it) => ({
          itemName: it.itemName,
          category: it.category,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
      });
    }
  }, [isOpen, isEditing, detailQuery.data, defaultProjectId, reset]);

  const watchedItems = useWatch({ control, name: 'items' });
  const watchedDiscount = useWatch({ control, name: 'discountAmount' });
  const watchedTaxRate = useWatch({ control, name: 'taxRate' });

  // Mirror of authoritative server rounding formula for live UX preview
  const preview = useMemo(() => {
    const subtotal = round2(
      (watchedItems ?? []).reduce((sum, it) => {
        const q = Number.isFinite(it?.quantity) ? Number(it.quantity) : 0;
        const p = Number.isFinite(it?.unitPrice) ? Number(it.unitPrice) : 0;
        return sum + round2(q * p);
      }, 0),
    );
    const discount = Number.isFinite(watchedDiscount) ? round2(Number(watchedDiscount)) : 0;
    const taxRate = Number.isFinite(watchedTaxRate) ? round2(Number(watchedTaxRate)) : 0;
    const taxable = Math.max(0, round2(subtotal - discount));
    const taxAmount = round2(taxable * (taxRate / 100));
    const total = round2(taxable + taxAmount);
    return { subtotal, discount, taxRate, taxAmount, total };
  }, [watchedItems, watchedDiscount, watchedTaxRate]);

  const saveMutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        leadId: v.leadId ? Number(v.leadId) : null,
        customerId: v.customerId ? Number(v.customerId) : null,
        dealId: v.dealId ? Number(v.dealId) : null,
        discountAmount: v.discountAmount,
        taxRate: v.taxRate,
        status: v.status,
        validUntil: v.validUntil || null,
        terms: v.terms || null,
        items: v.items,
      };
      return isEditing
        ? updateQuotation(editingQuotationId!, payload)
        : createQuotation({
            ...payload,
            projectId: v.projectId ? Number(v.projectId) : undefined,
          });
    },
    onSuccess: (saved) => {
      toast.success(
        isEditing
          ? `Updated ${saved.quoteNumber} (Total: ${formatCurrency(saved.totalAmount)})`
          : `Created ${saved.quoteNumber} (Total: ${formatCurrency(saved.totalAmount)})`,
      );
      void queryClient.invalidateQueries({ queryKey: ['quotations'] });
      void queryClient.invalidateQueries({ queryKey: ['quotation-detail', saved.id] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save quotation'));
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Quotation' : 'New Quotation'}
      subtitle="Totals are previewed live and authoritatively recalculated on the server inside a MySQL transaction."
      maxWidthClass="max-w-5xl"
    >
      {isEditing && detailQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <form
          onSubmit={handleSubmit((v) => saveMutation.mutate(v))}
          className="space-y-5"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {!isEditing && (isSuperAdmin || activeProjectId === 'all' || !activeProjectId) && (
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Project *
                </label>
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
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Lead
              </label>
              <Controller
                control={control}
                name="leadId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Lead"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable
                    searchPlaceholder="Search leads..."
                    options={[
                      { value: '', label: 'None' },
                      ...(leadsQuery.data?.items ?? []).map((l) => ({
                        value: String(l.id),
                        label: l.businessName,
                      })),
                    ]}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Customer
              </label>
              <Controller
                control={control}
                name="customerId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Customer"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable
                    searchPlaceholder="Search customers..."
                    options={[
                      { value: '', label: 'None' },
                      ...(customersQuery.data?.items ?? []).map((c) => ({
                        value: String(c.id),
                        label: c.businessName,
                      })),
                    ]}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Linked Deal
              </label>
              <Controller
                control={control}
                name="dealId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Linked Deal"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable
                    searchPlaceholder="Search deals..."
                    options={[
                      { value: '', label: 'None' },
                      ...(dealsQuery.data?.items ?? []).map((d) => ({
                        value: String(d.id),
                        label: d.title,
                      })),
                    ]}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Status / Valid Until
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Dropdown
                      ariaLabel="Status"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={QUOTATION_STATUS_OPTIONS}
                    />
                  )}
                />
                <input type="date" {...register('validUntil')} className={INPUT_CLASS} />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Line Items
              </h3>
              <button
                type="button"
                onClick={() =>
                  append({
                    itemName: '',
                    category: 'hardware',
                    quantity: 1,
                    unitPrice: 0,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </div>

            <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800">
              {fields.map((field, index) => {
                const lineQty = watchedItems?.[index]?.quantity ?? 0;
                const linePrice = watchedItems?.[index]?.unitPrice ?? 0;
                const lineTotal = round2(
                  (Number.isFinite(lineQty) ? lineQty : 0) *
                    (Number.isFinite(linePrice) ? linePrice : 0),
                );

                return (
                  <div
                    key={field.id}
                    className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_140px_90px_130px_110px_40px] sm:items-end"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Item description
                      </label>
                      <input
                        {...register(`items.${index}.itemName`)}
                        className={INPUT_CLASS}
                        placeholder="Touch POS Terminal..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Category
                      </label>
                      <Controller
                        control={control}
                        name={`items.${index}.category`}
                        render={({ field: catField }) => (
                          <Dropdown
                            ariaLabel={`Category for item ${index + 1}`}
                            value={catField.value}
                            onChange={catField.onChange}
                            onBlur={catField.onBlur}
                            options={ITEM_CATEGORY_OPTIONS}
                          />
                        )}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Qty
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0.01"
                        {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Unit Price (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        {...register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="pb-2 text-right text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(lineTotal)}
                    </div>
                    <button
                      type="button"
                      disabled={fields.length <= 1}
                      onClick={() => remove(index)}
                      aria-label="Remove item"
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 dark:border-slate-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
            {errors.items?.message && (
              <p className="px-4 pb-3 text-xs text-rose-600">{errors.items.message}</p>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Terms &amp; Conditions
              </label>
              <textarea {...register('terms')} rows={4} className={INPUT_CLASS} />
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Subtotal</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(preview.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="text-slate-600 dark:text-slate-400">Discount (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  {...register('discountAmount', { valueAsNumber: true })}
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="text-slate-600 dark:text-slate-400">Tax / GST (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  {...register('taxRate', { valueAsNumber: true })}
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Tax Amount</span>
                <span>{formatCurrency(preview.taxAmount)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-indigo-700 dark:border-slate-800 dark:text-indigo-400">
                <span>Grand Total</span>
                <span>{formatCurrency(preview.total)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saveMutation.isPending
                ? 'Saving...'
                : isEditing
                  ? 'Save Quotation'
                  : 'Create Quotation'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
