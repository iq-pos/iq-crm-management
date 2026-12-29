import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Can } from '../../components/common/Can.tsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/common/DataTable.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Pagination } from '../../components/common/Pagination.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { useLeadFilters } from '../../hooks/useLeadFilters.ts';
import { useModal } from '../../hooks/useModal.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  deleteLead,
  fetchLeads,
  fetchRepOptions,
} from '../../services/crm.service.ts';
import {
  formatCurrency,
  LEAD_PRIORITY_OPTIONS,
  LEAD_STATUS_OPTIONS,
  STORE_TYPE_OPTIONS,
  type Lead,
  type LeadPriority,
  type LeadStatus,
} from '../../types/crm.ts';
import { AssignLeadModal } from './AssignLeadModal.tsx';
import { ConvertLeadModal } from './ConvertLeadModal.tsx';
import { LeadFormModal } from './LeadFormModal.tsx';

const STATUS_TONE: Record<LeadStatus, 'indigo' | 'amber' | 'emerald' | 'rose' | 'slate'> = {
  new: 'indigo',
  contacted: 'slate',
  qualified: 'amber',
  proposal: 'amber',
  won: 'emerald',
  lost: 'rose',
};

const PRIORITY_TONE: Record<LeadPriority, 'emerald' | 'amber' | 'rose'> = {
  low: 'emerald',
  medium: 'amber',
  high: 'rose',
};

export function LeadsPage() {
  const queryClient = useQueryClient();
  const { canAny, activeProjectId } = usePermissions();
  const { filters, setFilter, toggleSort, resetFilters, hasActiveFilters } =
    useLeadFilters();
  const debouncedSearch = useDebounce(filters.search, 300);
  const pagination = usePagination(1, 10);

  const formModal = useModal<Lead | null>();
  const assignModal = useModal<Lead>();
  const convertModal = useModal<Lead>();
  const deleteConfirm = useModal<Lead>();

  const canFetchReps = canAny(['leads.assign', 'leads.create', 'leads.convert']);

  const repsQuery = useQuery({
    queryKey: ['rep-options'],
    queryFn: fetchRepOptions,
    enabled: canFetchReps,
  });

  const leadsQuery = useQuery({
    queryKey: [
      'leads',
      activeProjectId,
      {
        search: debouncedSearch,
        status: filters.status,
        priority: filters.priority,
        storeType: filters.storeType,
        assignedTo: filters.assignedTo,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        page: pagination.page,
        limit: pagination.limit,
      },
    ],
    queryFn: () =>
      fetchLeads({
        search: debouncedSearch.trim() || undefined,
        status: filters.status || undefined,
        priority: filters.priority || undefined,
        storeType: filters.storeType || undefined,
        assignedTo: filters.assignedTo ? Number(filters.assignedTo) : undefined,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteLead(id),
    onSuccess: () => {
      toast.success('Lead deleted.');
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      deleteConfirm.close();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to delete lead'));
    },
  });

  const leads = leadsQuery.data?.items ?? [];
  const meta = leadsQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };
  const reps = repsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<Lead>[]>(
    () => [
      {
        key: 'businessName',
        header: 'Business / Contact',
        sortable: true,
        render: (lead) => (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {lead.businessName}
              </p>
              {activeProjectId === 'all' && lead.projectCode && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: lead.projectColor ?? '#4f46e5' }}
                >
                  {lead.projectCode}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lead.contactName} · {lead.phone}
            </p>
            <p className="text-[11px] text-slate-400 capitalize dark:text-slate-500">
              {lead.storeType} · {lead.outletCount} outlet{lead.outletCount === 1 ? '' : 's'}
              {lead.city ? ` · ${lead.city}` : ''}
            </p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        render: (lead) => (
          <div className="space-y-1">
            <StatusBadge
              label={lead.status.toUpperCase()}
              tone={STATUS_TONE[lead.status]}
            />
            {lead.convertedCustomerId && (
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Customer #{lead.convertedCustomerId}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'priority',
        header: 'Priority',
        sortable: true,
        render: (lead) => (
          <StatusBadge
            label={lead.priority}
            tone={PRIORITY_TONE[lead.priority]}
          />
        ),
      },
      {
        key: 'estimatedValue',
        header: 'Est. Value',
        sortable: true,
        align: 'right',
        render: (lead) => (
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatCurrency(lead.estimatedValue)}
          </span>
        ),
      },
      {
        key: 'assignedTo',
        header: 'Assigned Rep',
        render: (lead) => (
          <span className="text-xs text-slate-700 dark:text-slate-300">
            {lead.assignedToName ?? 'Unassigned'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (lead) => (
          <div className="flex items-center justify-end gap-1.5">
            <Can permission="leads.convert">
              {!lead.convertedCustomerId && (
                <button
                  type="button"
                  onClick={() => convertModal.open(lead)}
                  title="Convert to customer"
                  aria-label={`Convert ${lead.businessName}`}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                </button>
              )}
            </Can>
            <Can permission="leads.assign">
              <button
                type="button"
                onClick={() => assignModal.open(lead)}
                title="Assign sales rep"
                aria-label={`Assign ${lead.businessName}`}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
              >
                <UserCheck className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="leads.edit">
              <button
                type="button"
                onClick={() => formModal.open(lead)}
                title="Edit lead"
                aria-label={`Edit ${lead.businessName}`}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="leads.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(lead)}
                title="Delete lead"
                aria-label={`Delete ${lead.businessName}`}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [activeProjectId, assignModal, convertModal, deleteConfirm, formModal],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <UserPlus className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Leads
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track POS prospects, assign sales reps, and convert won leads into customers transactionally.
          </p>
        </div>

        <Can permission="leads.create">
          <button
            type="button"
            onClick={() => formModal.open(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Lead
          </button>
        </Can>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={filters.search}
          onChange={(val) => {
            setFilter('search', val);
            pagination.reset();
          }}
          placeholder="Search business, contact, phone, city..."
          label="Search leads"
          className="min-w-[220px] flex-1"
        />

        <Dropdown
          ariaLabel="Filter by status"
          fullWidth={false}
          className="min-w-[155px]"
          searchable={LEAD_STATUS_OPTIONS.length > 5}
          value={filters.status}
          onChange={(val) => {
            setFilter('status', val as LeadStatus | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...LEAD_STATUS_OPTIONS,
          ]}
        />

        <Dropdown
          ariaLabel="Filter by priority"
          fullWidth={false}
          className="min-w-[150px]"
          value={filters.priority}
          onChange={(val) => {
            setFilter('priority', val as LeadPriority | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All priorities' },
            ...LEAD_PRIORITY_OPTIONS,
          ]}
        />

        <Dropdown
          ariaLabel="Filter by store type"
          fullWidth={false}
          className="min-w-[165px]"
          searchable={STORE_TYPE_OPTIONS.length > 5}
          value={filters.storeType}
          onChange={(val) => {
            setFilter('storeType', val as typeof filters.storeType);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All store types' },
            ...STORE_TYPE_OPTIONS,
          ]}
        />

        {canFetchReps && reps.length > 0 && (
          <Dropdown
            ariaLabel="Filter by assignee"
            fullWidth={false}
            className="min-w-[165px]"
            searchable={reps.length > 5}
            searchPlaceholder="Search reps..."
            value={filters.assignedTo}
            onChange={(val) => {
              setFilter('assignedTo', val);
              pagination.reset();
            }}
            options={[
              { value: '', label: 'All reps' },
              ...reps.map((r) => ({ value: String(r.id), label: r.fullName })),
            ]}
          />
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              resetFilters();
              pagination.reset();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={leads}
        rowKey={(l) => l.id}
        isLoading={leadsQuery.isLoading}
        errorMessage={
          leadsQuery.isError
            ? getApiErrorMessage(leadsQuery.error, 'Failed to load leads')
            : null
        }
        sortBy={filters.sortBy}
        sortOrder={filters.sortOrder}
        onSort={(col) => {
          toggleSort(col);
          pagination.reset();
        }}
        emptyTitle="No leads found"
        emptyDescription="Create your first IQ POS lead or clear active filters."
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

      <LeadFormModal
        isOpen={formModal.isOpen}
        editingLead={formModal.data ?? null}
        reps={reps}
        onClose={formModal.close}
      />

      <AssignLeadModal
        lead={assignModal.isOpen ? (assignModal.data ?? null) : null}
        reps={reps}
        onClose={assignModal.close}
      />

      <ConvertLeadModal
        lead={convertModal.isOpen ? (convertModal.data ?? null) : null}
        reps={reps}
        onClose={convertModal.close}
      />

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        onClose={deleteConfirm.close}
        onConfirm={() => {
          if (deleteConfirm.data) deleteMutation.mutate(deleteConfirm.data.id);
        }}
        title="Delete lead?"
        description={`"${deleteConfirm.data?.businessName ?? ''}" will be soft-deleted and hidden from active CRM views.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
