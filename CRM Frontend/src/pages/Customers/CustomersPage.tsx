import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { useModal } from '../../hooks/useModal.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  deleteCustomer,
  fetchCustomers,
  fetchRepOptions,
} from '../../services/crm.service.ts';
import {
  CUSTOMER_STATUS_OPTIONS,
  STORE_TYPE_OPTIONS,
  type Customer,
  type CustomerStatus,
} from '../../types/crm.ts';
import { CustomerDetailModal } from './CustomerDetailModal.tsx';
import { CustomerFormModal } from './CustomerFormModal.tsx';

const STATUS_TONE: Record<CustomerStatus, 'emerald' | 'amber' | 'rose'> = {
  active: 'emerald',
  inactive: 'amber',
  churned: 'rose',
};

export function CustomersPage() {
  const queryClient = useQueryClient();
  const { canAny, activeProjectId } = usePermissions();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [storeTypeFilter, setStoreTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const formModal = useModal<Customer | null>();
  const detailModal = useModal<number>();
  const deleteConfirm = useModal<Customer>();

  const canFetchReps = canAny(['customers.create', 'customers.edit']);
  const repsQuery = useQuery({
    queryKey: ['rep-options'],
    queryFn: fetchRepOptions,
    enabled: canFetchReps,
  });

  const customersQuery = useQuery({
    queryKey: [
      'customers',
      activeProjectId,
      {
        search: debouncedSearch,
        statusFilter,
        storeTypeFilter,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: pagination.limit,
      },
    ],
    queryFn: () =>
      fetchCustomers({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        storeType: storeTypeFilter || undefined,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteCustomer(id),
    onSuccess: () => {
      toast.success('Customer deleted.');
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-team'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] });
      deleteConfirm.close();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to delete customer'));
    },
  });

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('asc');
    }
    pagination.reset();
  };

  const customers = customersQuery.data?.items ?? [];
  const meta = customersQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };
  const reps = repsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<Customer>[]>(
    () => [
      {
        key: 'businessName',
        header: 'Business / Contact',
        sortable: true,
        render: (c) => (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {c.businessName}
              </p>
              {activeProjectId === 'all' && c.projectCode && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: c.projectColor ?? '#4f46e5' }}
                >
                  {c.projectCode}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {c.contactName} · {c.phone}
            </p>
            {c.leadId && (
              <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                From Lead #{c.leadId}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'outletCount',
        header: 'Store / Outlets',
        sortable: true,
        render: (c) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800 capitalize dark:text-slate-200">
              {c.storeType}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              {c.outletCount} outlet{c.outletCount === 1 ? '' : 's'}
            </p>
          </div>
        ),
      },
      {
        key: 'posPlan',
        header: 'POS Plan',
        render: (c) => (
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {c.posPlan ?? '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        render: (c) => (
          <StatusBadge label={c.status} tone={STATUS_TONE[c.status]} />
        ),
      },
      {
        key: 'owner',
        header: 'Account Owner',
        render: (c) => (
          <span className="text-xs text-slate-700 dark:text-slate-300">
            {c.accountOwnerName ?? 'Unassigned'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (c) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => detailModal.open(c.id)}
              title="View history & owner"
              aria-label={`View ${c.businessName}`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Eye className="h-4 w-4" />
            </button>
            <Can permission="customers.edit">
              <button
                type="button"
                onClick={() => formModal.open(c)}
                title="Edit customer"
                aria-label={`Edit ${c.businessName}`}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="customers.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(c)}
                title="Delete customer"
                aria-label={`Delete ${c.businessName}`}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [activeProjectId, deleteConfirm, detailModal, formModal],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Building2 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage active IQ POS accounts, originating lead history, and account ownership.
          </p>
        </div>

        <Can permission="customers.create">
          <button
            type="button"
            onClick={() => formModal.open(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        </Can>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            pagination.reset();
          }}
          placeholder="Search business, contact, POS plan, city..."
          label="Search customers"
          className="min-w-[220px] flex-1"
        />

        <Dropdown
          ariaLabel="Filter by status"
          fullWidth={false}
          className="min-w-[155px]"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...CUSTOMER_STATUS_OPTIONS,
          ]}
        />

        <Dropdown
          ariaLabel="Filter by store type"
          fullWidth={false}
          className="min-w-[165px]"
          searchable={STORE_TYPE_OPTIONS.length > 5}
          value={storeTypeFilter}
          onChange={(val) => {
            setStoreTypeFilter(val);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All store types' },
            ...STORE_TYPE_OPTIONS,
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        data={customers}
        rowKey={(c) => c.id}
        isLoading={customersQuery.isLoading}
        errorMessage={
          customersQuery.isError
            ? getApiErrorMessage(customersQuery.error, 'Failed to load customers')
            : null
        }
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={handleSort}
        emptyTitle="No customers yet"
        emptyDescription="Convert a qualified lead or add a customer account directly."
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

      <CustomerFormModal
        isOpen={formModal.isOpen}
        editingCustomer={formModal.data ?? null}
        reps={reps}
        onClose={formModal.close}
      />

      <CustomerDetailModal
        customerId={detailModal.isOpen ? (detailModal.data ?? null) : null}
        reps={reps}
        onClose={detailModal.close}
      />

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        onClose={deleteConfirm.close}
        onConfirm={() => {
          if (deleteConfirm.data) deleteMutation.mutate(deleteConfirm.data.id);
        }}
        title="Delete customer?"
        description={`"${deleteConfirm.data?.businessName ?? ''}" will be soft-deleted from active customer views.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
