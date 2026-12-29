import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CheckCircle2, Pencil, PhoneCall, Plus, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Can } from '../../components/common/Can.tsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/common/DataTable.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { Pagination } from '../../components/common/Pagination.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { useModal } from '../../hooks/useModal.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { fetchCustomers, fetchLeads } from '../../services/crm.service.ts';
import {
  completeFollowUp,
  createFollowUp,
  deleteFollowUp,
  fetchFollowUps,
  updateFollowUp,
} from '../../services/operations.service.ts';
import {
  FOLLOW_UP_TYPE_OPTIONS,
  type FollowUp,
  type FollowUpTab,
  type FollowUpType,
} from '../../types/operations.ts';

const schema = z.object({
  projectId: z.string(),
  leadId: z.string(),
  customerId: z.string(),
  type: z.enum(['call', 'whatsapp', 'email', 'visit']),
  dueAt: z.string().min(1, 'Due date & time is required'),
  notes: z.string().trim().max(3000),
});

type FormValues = z.infer<typeof schema>;

const TABS: Array<{ key: FollowUpTab; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
];

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

function toLocalDateTimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FollowUpsPage() {
  const queryClient = useQueryClient();
  const { assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();
  const defaultProjectId =
    typeof activeProjectId === 'number'
      ? String(activeProjectId)
      : assignedProjects[0]
        ? String(assignedProjects[0].id)
        : '';
  const [tab, setTab] = useState<FollowUpTab>('today');
  const [typeFilter, setTypeFilter] = useState<FollowUpType | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const formModal = useModal<FollowUp | null>();
  const deleteConfirm = useModal<FollowUp>();

  const followUpsQuery = useQuery({
    queryKey: [
      'follow-ups',
      activeProjectId,
      { tab, typeFilter, search: debouncedSearch, page: pagination.page, limit: pagination.limit },
    ],
    queryFn: () =>
      fetchFollowUps({
        tab,
        type: typeFilter,
        search: debouncedSearch.trim() || undefined,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const leadsQuery = useQuery({
    queryKey: ['leads-options'],
    queryFn: () => fetchLeads({ page: 1, limit: 100 }),
    enabled: formModal.isOpen,
  });

  const customersQuery = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => fetchCustomers({ page: 1, limit: 100 }),
    enabled: formModal.isOpen,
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
      type: 'call',
      dueAt: toLocalDateTimeInput(),
      notes: '',
    },
  });

  const editing = formModal.data ?? null;

  useEffect(() => {
    if (!formModal.isOpen) return;
    if (editing) {
      reset({
        projectId: editing.projectId ? String(editing.projectId) : '',
        leadId: editing.leadId ? String(editing.leadId) : '',
        customerId: editing.customerId ? String(editing.customerId) : '',
        type: editing.type,
        dueAt: toLocalDateTimeInput(editing.dueAt),
        notes: editing.notes ?? '',
      });
    } else {
      reset({
        projectId: defaultProjectId,
        leadId: '',
        customerId: '',
        type: 'call',
        dueAt: toLocalDateTimeInput(),
        notes: '',
      });
    }
  }, [formModal.isOpen, editing, defaultProjectId, reset]);

  const saveMutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        leadId: v.leadId ? Number(v.leadId) : null,
        customerId: v.customerId ? Number(v.customerId) : null,
        type: v.type,
        dueAt: new Date(v.dueAt).toISOString(),
        notes: v.notes || null,
      };
      return editing
        ? updateFollowUp(editing.id, payload)
        : createFollowUp({
            ...payload,
            projectId: v.projectId ? Number(v.projectId) : undefined,
          });
    },
    onSuccess: () => {
      toast.success(editing ? 'Follow-up updated.' : 'Follow-up scheduled.');
      void queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      formModal.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save follow-up')),
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => completeFollowUp(id),
    onSuccess: () => {
      toast.success('Follow-up marked completed.');
      void queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to complete follow-up')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteFollowUp(id),
    onSuccess: () => {
      toast.success('Follow-up deleted.');
      void queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      deleteConfirm.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete follow-up')),
  });

  const items = followUpsQuery.data?.items ?? [];
  const counts = followUpsQuery.data?.tabCounts ?? {
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
  };
  const meta = followUpsQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };

  const columns = useMemo<DataTableColumn<FollowUp>[]>(
    () => [
      {
        key: 'linked',
        header: 'Lead / Customer',
        render: (f) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {f.leadName ?? f.customerName ?? 'General task'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {f.notes ?? 'No notes'}
            </p>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Channel',
        render: (f) => <StatusBadge label={f.type} tone="indigo" />,
      },
      {
        key: 'dueAt',
        header: 'Due At',
        render: (f) => (
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {format(new Date(f.dueAt), 'dd MMM yyyy, hh:mm a')}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (f) => (
          <StatusBadge
            label={f.status}
            tone={
              f.status === 'completed'
                ? 'emerald'
                : f.status === 'missed'
                  ? 'rose'
                  : 'amber'
            }
          />
        ),
      },
      {
        key: 'assignee',
        header: 'Assigned To',
        render: (f) => (
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {f.assignedToName ?? '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (f) => (
          <div className="flex items-center justify-end gap-1.5">
            <Can permission="follow_ups.edit">
              {f.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => completeMutation.mutate(f.id)}
                  title="Mark completed"
                  aria-label="Mark completed"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => formModal.open(f)}
                title="Edit follow-up"
                aria-label="Edit follow-up"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="follow_ups.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(f)}
                title="Delete follow-up"
                aria-label="Delete follow-up"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [completeMutation, deleteConfirm, formModal],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <PhoneCall className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Follow-ups
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stay on top of today&apos;s calls, WhatsApp check-ins, overdue reminders, and completed outreach.
          </p>
        </div>

        <Can permission="follow_ups.create">
          <button
            type="button"
            onClick={() => formModal.open(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Schedule Follow-up
          </button>
        </Can>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const badge =
            t.key === 'today'
              ? counts.today
              : t.key === 'upcoming'
                ? counts.upcoming
                : t.key === 'overdue'
                  ? counts.overdue
                  : t.key === 'completed'
                    ? counts.completed
                    : null;

          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                pagination.reset();
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
              {badge !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    active
                      ? 'bg-white/20 text-white'
                      : t.key === 'overdue' && badge > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            pagination.reset();
          }}
          placeholder="Search notes, lead, or customer..."
          label="Search follow-ups"
          className="min-w-[220px] flex-1"
        />
        <Dropdown
          ariaLabel="Filter by channel"
          fullWidth={false}
          className="min-w-[155px]"
          value={typeFilter}
          onChange={(val) => {
            setTypeFilter(val as FollowUpType | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All channels' },
            ...FOLLOW_UP_TYPE_OPTIONS,
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        data={items}
        rowKey={(f) => f.id}
        isLoading={followUpsQuery.isLoading}
        errorMessage={
          followUpsQuery.isError
            ? getApiErrorMessage(followUpsQuery.error, 'Failed to load follow-ups')
            : null
        }
        emptyTitle="No follow-ups in this view"
        emptyDescription="Schedule a follow-up call, WhatsApp message, email, or store visit."
        footer={
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            limit={meta.limit}
            onPageChange={pagination.setPage}
            onLimitChange={pagination.setLimit}
          />
        }
      />

      <Modal
        isOpen={formModal.isOpen}
        onClose={formModal.close}
        title={editing ? 'Edit Follow-up' : 'Schedule Follow-up'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          {!editing && (isSuperAdmin || activeProjectId === 'all' || !activeProjectId) && (
            <div>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Channel
              </label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Channel"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={FOLLOW_UP_TYPE_OPTIONS}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Due Date &amp; Time *
              </label>
              <input type="datetime-local" {...register('dueAt')} className={INPUT_CLASS} />
              {errors.dueAt && (
                <p className="mt-1 text-xs text-rose-600">{errors.dueAt.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Link Lead
              </label>
              <Controller
                control={control}
                name="leadId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Link Lead"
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
                Link Customer
              </label>
              <Controller
                control={control}
                name="customerId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Link Customer"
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea {...register('notes')} rows={3} className={INPUT_CLASS} placeholder="Reminder details..." />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={formModal.close}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save' : 'Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        onClose={deleteConfirm.close}
        onConfirm={() => {
          if (deleteConfirm.data) deleteMutation.mutate(deleteConfirm.data.id);
        }}
        title="Delete follow-up?"
        description="This follow-up reminder will be permanently deleted."
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
