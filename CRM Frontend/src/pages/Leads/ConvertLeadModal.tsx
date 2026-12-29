import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { getApiErrorMessage } from '../../services/api.ts';
import { convertLead } from '../../services/crm.service.ts';
import type { Lead, RepOption } from '../../types/crm.ts';

const schema = z.object({
  posPlan: z.string().trim().max(100),
  billingAddress: z.string().trim().max(255),
  taxId: z.string().trim().max(64),
  accountOwnerId: z.string(),
  createDeal: z.boolean(),
  dealTitle: z.string().trim().max(180),
});

type FormValues = z.infer<typeof schema>;

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

interface ConvertLeadModalProps {
  lead: Lead | null;
  reps: RepOption[];
  onClose: () => void;
}

export function ConvertLeadModal({ lead, reps, onClose }: ConvertLeadModalProps) {
  const queryClient = useQueryClient();

  const { register, handleSubmit, control, reset } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      posPlan: 'IQ POS Pro Annual',
      billingAddress: '',
      taxId: '',
      accountOwnerId: '',
      createDeal: true,
      dealTitle: '',
    },
  });

  useEffect(() => {
    if (lead) {
      reset({
        posPlan: 'IQ POS Pro Annual',
        billingAddress: '',
        taxId: '',
        accountOwnerId: lead.assignedTo ? String(lead.assignedTo) : '',
        createDeal: true,
        dealTitle: `${lead.businessName} POS Onboarding`,
      });
    }
  }, [lead, reset]);

  const createDeal = useWatch({ control, name: 'createDeal' });

  const mutation = useMutation({
    mutationFn: (v: FormValues) =>
      convertLead(lead!.id, {
        posPlan: v.posPlan || null,
        billingAddress: v.billingAddress || null,
        taxId: v.taxId || null,
        accountOwnerId: v.accountOwnerId ? Number(v.accountOwnerId) : null,
        createDeal: v.createDeal,
        dealTitle: v.dealTitle || undefined,
      }),
    onSuccess: (result) => {
      toast.success(
        `Converted "${result.lead.businessName}" into Customer #${result.customerId}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to convert lead'));
    },
  });

  return (
    <Modal
      isOpen={Boolean(lead)}
      onClose={onClose}
      title="Convert Lead to Customer"
      subtitle={lead ? `${lead.businessName} · ${lead.contactName}` : undefined}
      maxWidthClass="max-w-lg"
    >
      <form
        onSubmit={handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
          Runs atomically in a MySQL transaction: creates the customer, marks this lead as <strong>Won</strong>, links open deals, and prevents duplicate conversion (409).
        </p>

        <div>
          <label className={LABEL_CLASS}>POS Plan</label>
          <input {...register('posPlan')} className={INPUT_CLASS} placeholder="IQ POS Pro Annual" />
        </div>

        <div>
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
                  { value: '', label: 'Keep current lead assignee' },
                  ...reps.map((r) => ({
                    value: String(r.id),
                    label: `${r.fullName} (${r.roleName})`,
                  })),
                ]}
              />
            )}
          />
        </div>

        <div>
          <label className={LABEL_CLASS}>Billing address</label>
          <input {...register('billingAddress')} className={INPUT_CLASS} placeholder="Street, landmark..." />
        </div>

        <div>
          <label className={LABEL_CLASS}>GST / Tax ID</label>
          <input {...register('taxId')} className={INPUT_CLASS} placeholder="Optional" />
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            {...register('createDeal')}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Create a closed-won onboarding deal automatically
        </label>

        {createDeal && (
          <div>
            <label className={LABEL_CLASS}>Deal title</label>
            <input {...register('dealTitle')} className={INPUT_CLASS} />
          </div>
        )}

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
            className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Converting...' : 'Convert to Customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
