import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Can } from '../../components/common/Can.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  fetchCustomerDetail,
  reassignCustomerOwner,
} from '../../services/crm.service.ts';
import { formatCurrency, type RepOption } from '../../types/crm.ts';

interface CustomerDetailModalProps {
  customerId: number | null;
  reps: RepOption[];
  onClose: () => void;
}

export function CustomerDetailModal({
  customerId,
  reps,
  onClose,
}: CustomerDetailModalProps) {
  const queryClient = useQueryClient();
  const [selectedOwner, setSelectedOwner] = useState('');

  const detailQuery = useQuery({
    queryKey: ['customer-detail', customerId],
    queryFn: () => fetchCustomerDetail(customerId!),
    enabled: customerId !== null,
  });

  const ownerMutation = useMutation({
    mutationFn: (ownerId: number) =>
      reassignCustomerOwner(customerId!, ownerId),
    onSuccess: (updated) => {
      toast.success(
        `Account owner updated to ${updated.accountOwnerName ?? 'selected rep'}.`,
      );
      setSelectedOwner('');
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      void queryClient.invalidateQueries({ queryKey: ['customer-detail', customerId] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to reassign owner'));
    },
  });

  const customer = detailQuery.data;

  return (
    <Modal
      isOpen={customerId !== null}
      onClose={() => {
        setSelectedOwner('');
        onClose();
      }}
      title={customer?.businessName ?? 'Customer Profile'}
      subtitle={customer ? `${customer.contactName} · ${customer.phone}` : undefined}
      maxWidthClass="max-w-2xl"
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : detailQuery.isError || !customer ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">
          {getApiErrorMessage(detailQuery.error, 'Unable to load customer details')}
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Deals', value: customer.history.counts.deals },
              { label: 'Follow-ups', value: customer.history.counts.followUps },
              { label: 'Meetings', value: customer.history.counts.meetings },
              { label: 'Quotations', value: customer.history.counts.quotations },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-950"
              >
                <p className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {stat.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-2 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">POS Plan</p>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {customer.posPlan ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Outlets / Type</p>
              <p className="font-medium text-slate-900 capitalize dark:text-slate-100">
                {customer.outletCount} · {customer.storeType}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Originating Lead</p>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {customer.leadId ? (
                  <>
                    Lead #{customer.leadId}{' '}
                    {customer.leadSource && (
                      <span className="text-xs text-slate-500">
                        ({customer.leadSource}
                        {customer.leadCreatedAt
                          ? ` · ${format(new Date(customer.leadCreatedAt), 'dd MMM yyyy')}`
                          : ''}
                        )
                      </span>
                    )}
                  </>
                ) : (
                  'Created directly'
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Location / Tax ID</p>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {[customer.city, customer.state].filter(Boolean).join(', ') || '—'}
                {customer.taxId ? ` · ${customer.taxId}` : ''}
              </p>
            </div>
          </div>

          <Can permission="customers.edit">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Account Owner: {customer.accountOwnerName ?? 'Unassigned'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Dropdown
                  ariaLabel="Reassign account owner"
                  fullWidth={false}
                  className="min-w-[200px] flex-1"
                  searchable={reps.length > 5}
                  searchPlaceholder="Search reps..."
                  placeholder="Reassign account owner..."
                  value={selectedOwner}
                  onChange={setSelectedOwner}
                  options={[
                    { value: '', label: 'Reassign account owner...' },
                    ...reps.map((r) => ({
                      value: String(r.id),
                      label: `${r.fullName} (${r.roleName})`,
                    })),
                  ]}
                />
                <button
                  type="button"
                  disabled={!selectedOwner || ownerMutation.isPending}
                  onClick={() => ownerMutation.mutate(Number(selectedOwner))}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {ownerMutation.isPending ? 'Updating...' : 'Reassign'}
                </button>
              </div>
            </div>
          </Can>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Linked Deals History
            </h3>
            {customer.history.recentDeals.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No deals linked to this account yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {customer.history.recentDeals.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {d.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Close target: {d.expectedCloseDate ?? '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={d.stage.replace('_', ' ')}
                        tone={d.stage === 'closed_won' ? 'emerald' : 'slate'}
                      />
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(d.value)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
