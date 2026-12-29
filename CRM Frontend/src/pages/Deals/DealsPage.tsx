import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Handshake, Kanban, List, Pencil, Plus, Trash2 } from 'lucide-react';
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
  createDeal,
  deleteDeal,
  fetchDeals,
  updateDeal,
  updateDealStage,
} from '../../services/operations.service.ts';
import { formatCurrency } from '../../types/crm.ts';
import {
  DEAL_STAGE_OPTIONS,
  type Deal,
  type DealStage,
} from '../../types/operations.ts';
import { DealsKanbanBoard } from './DealsKanbanBoard.tsx';

const schema = z.object({
  projectId: z.string(),
  title: z.string().trim().min(2, 'Title is required').max(180),
  leadId: z.string(),
  customerId: z.string(),
  stage: z.enum([
    'discovery',
    'demo_scheduled',
    'proposal_sent',
    'negotiation',
    'closed_won',
    'closed_lost',
  ]),
  value: z.number().min(0),
  expectedCloseDate: z.string(),
});

type FormValues = z.infer<typeof schema>;

const STAGE_TONE: Record<DealStage, 'slate' | 'indigo' | 'amber' | 'emerald' | 'rose'> = {
  discovery: 'slate',
  demo_scheduled: 'indigo',
  proposal_sent: 'amber',
  negotiation: 'amber',
  closed_won: 'emerald',
  closed_lost: 'rose',
};

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

export function DealsPage() {
  const queryClient = useQueryClient();
  const { can, assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();
  const defaultProjectId =
    typeof activeProjectId === 'number'
      ? String(activeProjectId)
      : assignedProjects[0]
        ? String(assignedProjects[0].id)
        : '';
  const [stageFilter, setStageFilter] = useState<DealStage | ''>('');
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const formModal = useModal<Deal | null>();
  const deleteConfirm = useModal<Deal>();

  const dealsQuery = useQuery({
    queryKey: [
      'deals',
      activeProjectId,
      {
        stageFilter: viewMode === 'kanban' ? '' : stageFilter,
        search: debouncedSearch,
        page: viewMode === 'kanban' ? 1 : pagination.page,
        limit: viewMode === 'kanban' ? 100 : pagination.limit,
      },
    ],
    queryFn: () =>
      fetchDeals({
        stage: viewMode === 'kanban' ? '' : stageFilter,
        search: debouncedSearch.trim() || undefined,
        page: viewMode === 'kanban' ? 1 : pagination.page,
        limit: viewMode === 'kanban' ? 100 : pagination.limit,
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
      title: '',
      leadId: '',
      customerId: '',
      stage: 'discovery',
      value: 0,
      expectedCloseDate: '',
    },
  });

  const editing = formModal.data ?? null;

  useEffect(() => {
    if (!formModal.isOpen) return;
    if (editing) {
      reset({
        projectId: editing.projectId ? String(editing.projectId) : '',
        title: editing.title,
        leadId: editing.leadId ? String(editing.leadId) : '',
        customerId: editing.customerId ? String(editing.customerId) : '',
        stage: editing.stage,
        value: editing.value,
        expectedCloseDate: editing.expectedCloseDate ?? '',
      });
    } else {
      reset({
        projectId: defaultProjectId,
        title: '',
        leadId: '',
        customerId: '',
        stage: 'discovery',
        value: 0,
        expectedCloseDate: '',
      });
    }
  }, [formModal.isOpen, editing, defaultProjectId, reset]);

  const saveMutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        title: v.title,
        leadId: v.leadId ? Number(v.leadId) : null,
        customerId: v.customerId ? Number(v.customerId) : null,
        stage: v.stage,
        value: v.value,
        expectedCloseDate: v.expectedCloseDate || null,
      };
      return editing
        ? updateDeal(editing.id, payload)
        : createDeal({
            ...payload,
            projectId: v.projectId ? Number(v.projectId) : undefined,
          });
    },
    onSuccess: () => {
      toast.success(editing ? 'Deal updated.' : 'Deal created.');
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      formModal.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save deal')),
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: number; stage: DealStage }) =>
      updateDealStage(id, stage),
    onSuccess: () => {
      toast.success('Deal stage updated.');
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to move deal stage')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteDeal(id),
    onSuccess: () => {
      toast.success('Deal deleted.');
      void queryClient.invalidateQueries({ queryKey: ['deals'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      deleteConfirm.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete deal')),
  });

  const dealsData = dealsQuery.data;
  const stageMap = useMemo(() => {
    const map = new Map<DealStage, { count: number; totalValue: number }>();
    for (const s of dealsData?.stageSummary ?? []) {
      map.set(s.stage, { count: s.count, totalValue: s.totalValue });
    }
    return map;
  }, [dealsData]);

  const meta = dealsData?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };

  const canEdit = can('deals.edit');

  const columns = useMemo<DataTableColumn<Deal>[]>(
    () => [
      {
        key: 'title',
        header: 'Deal / Account',
        render: (d) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {d.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {d.customerName ?? d.leadName ?? 'Unlinked'} · Owner:{' '}
              {d.assignedToName ?? '—'}
            </p>
          </div>
        ),
      },
      {
        key: 'stage',
        header: 'Pipeline Stage',
        render: (d) =>
          canEdit ? (
            <Dropdown
              ariaLabel={`Stage for ${d.title}`}
              size="sm"
              fullWidth={false}
              className="min-w-[145px]"
              minMenuWidth={165}
              searchable={DEAL_STAGE_OPTIONS.length > 5}
              value={d.stage}
              onChange={(val) =>
                stageMutation.mutate({
                  id: d.id,
                  stage: val as DealStage,
                })
              }
              options={DEAL_STAGE_OPTIONS}
            />
          ) : (
            <StatusBadge
              label={d.stage.replace('_', ' ')}
              tone={STAGE_TONE[d.stage]}
            />
          ),
      },
      {
        key: 'value',
        header: 'Value',
        align: 'right',
        render: (d) => (
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatCurrency(d.value)}
          </span>
        ),
      },
      {
        key: 'expectedCloseDate',
        header: 'Target Close',
        render: (d) => (
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {d.expectedCloseDate ?? '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (d) => (
          <div className="flex items-center justify-end gap-1.5">
            <Can permission="deals.edit">
              <button
                type="button"
                onClick={() => formModal.open(d)}
                title="Edit deal"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="deals.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(d)}
                title="Delete deal"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [canEdit, deleteConfirm, formModal, stageMutation],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Handshake className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Deals Pipeline
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Filter deals by stage, monitor pipeline value, and transition stages inline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'table'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'kanban'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>

          <Can permission="deals.create">
            <button
              type="button"
              onClick={() => formModal.open(null)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Deal
            </button>
          </Can>
        </div>
      </div>

      {/* Stage Filter Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {DEAL_STAGE_OPTIONS.map((stage) => {
          const stat = stageMap.get(stage.value) ?? { count: 0, totalValue: 0 };
          const active = stageFilter === stage.value;
          return (
            <button
              key={stage.value}
              type="button"
              onClick={() => {
                setStageFilter((prev) => (prev === stage.value ? '' : stage.value));
                pagination.reset();
              }}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/50'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {stage.label}
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {stat.count}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {formatCurrency(stat.totalValue)}
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            pagination.reset();
          }}
          placeholder="Search deal title, lead, or customer..."
          label="Search deals"
          className="min-w-[220px] flex-1"
        />
        {stageFilter && (
          <button
            type="button"
            onClick={() => {
              setStageFilter('');
              pagination.reset();
            }}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Show all stages
          </button>
        )}
      </div>

      {viewMode === 'kanban' ? (
        <DealsKanbanBoard
          deals={dealsData?.items ?? []}
          canDrag={canEdit}
          onMoveStage={(dealId, nextStage) =>
            stageMutation.mutate({ id: dealId, stage: nextStage })
          }
          onEdit={(deal) => {
            if (canEdit) formModal.open(deal);
          }}
        />
      ) : (
        <DataTable
          columns={columns}
          data={dealsData?.items ?? []}
          rowKey={(d) => d.id}
          isLoading={dealsQuery.isLoading}
          errorMessage={
            dealsQuery.isError
              ? getApiErrorMessage(dealsQuery.error, 'Failed to load deals')
              : null
          }
          emptyTitle="No deals in this stage"
          emptyDescription="Create a deal or clear the active stage filter."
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
      )}

      <Modal
        isOpen={formModal.isOpen}
        onClose={formModal.close}
        title={editing ? 'Edit Deal' : 'New Deal'}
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Deal title *
            </label>
            <input {...register('title')} className={INPUT_CLASS} placeholder="e.g. FreshMart 5-Outlet POS" />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Stage
              </label>
              <Controller
                control={control}
                name="stage"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Stage"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable={DEAL_STAGE_OPTIONS.length > 5}
                    options={DEAL_STAGE_OPTIONS}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Deal value (₹)
              </label>
              <input
                type="number"
                min={0}
                step="100"
                {...register('value', { valueAsNumber: true })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Expected close date
              </label>
              <input type="date" {...register('expectedCloseDate')} className={INPUT_CLASS} />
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
            <div className="sm:col-span-2">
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
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save' : 'Create Deal'}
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
        title="Delete deal?"
        description={`"${deleteConfirm.data?.title ?? ''}" will be permanently deleted from the pipeline.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
