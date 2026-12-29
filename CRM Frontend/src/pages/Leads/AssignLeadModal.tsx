import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { getApiErrorMessage } from '../../services/api.ts';
import { assignLead } from '../../services/crm.service.ts';
import type { Lead, RepOption } from '../../types/crm.ts';

const schema = z.object({
  assignedTo: z.string().min(1, 'Please select a sales rep'),
});

type FormValues = z.infer<typeof schema>;

interface AssignLeadModalProps {
  lead: Lead | null;
  reps: RepOption[];
  onClose: () => void;
}

export function AssignLeadModal({ lead, reps, onClose }: AssignLeadModalProps) {
  const queryClient = useQueryClient();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { assignedTo: '' },
  });

  useEffect(() => {
    if (lead) {
      reset({ assignedTo: lead.assignedTo ? String(lead.assignedTo) : '' });
    }
  }, [lead, reset]);

  const mutation = useMutation({
    mutationFn: (assignedTo: number) => assignLead(lead!.id, assignedTo),
    onSuccess: (updated) => {
      toast.success(
        `Assigned "${updated.businessName}" to ${updated.assignedToName ?? 'rep'}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to assign lead'));
    },
  });

  return (
    <Modal
      isOpen={Boolean(lead)}
      onClose={onClose}
      title="Assign Sales Rep"
      subtitle={lead ? lead.businessName : undefined}
      maxWidthClass="max-w-md"
    >
      <form
        onSubmit={handleSubmit((v) => mutation.mutate(Number(v.assignedTo)))}
        className="space-y-4"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Select sales representative
          </label>
          <Controller
            control={control}
            name="assignedTo"
            render={({ field }) => (
              <Dropdown
                ariaLabel="Select sales representative"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                searchable={reps.length > 5}
                searchPlaceholder="Search reps..."
                placeholder="Choose a rep..."
                error={errors.assignedTo?.message}
                options={[
                  { value: '', label: 'Choose a rep...' },
                  ...reps.map((r) => ({
                    value: String(r.id),
                    label: `${r.fullName} (${r.roleName})`,
                  })),
                ]}
              />
            )}
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Assigning...' : 'Assign Lead'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
