import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react';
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
  deleteQuotation,
  downloadQuotationPdf,
  fetchQuotations,
  updateQuotationStatus,
} from '../../services/operations.service.ts';
import { formatCurrency } from '../../types/crm.ts';
import {
  QUOTATION_STATUS_OPTIONS,
  type Quotation,
  type QuotationStatus,
} from '../../types/operations.ts';
import { QuotationAttachmentsModal } from './QuotationAttachmentsModal.tsx';
import { QuotationBuilderModal } from './QuotationBuilderModal.tsx';

const STATUS_TONE: Record<QuotationStatus, 'slate' | 'indigo' | 'emerald' | 'rose' | 'amber'> = {
  draft: 'slate',
  sent: 'indigo',
  accepted: 'emerald',
  rejected: 'rose',
  expired: 'amber',
};

export function QuotationsPage() {
  const queryClient = useQueryClient();
  const { can, activeProjectId } = usePermissions();
  const [statusFilter, setStatusFilter] = useState<QuotationStatus | ''>('');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const builderModal = useModal<number | null>();
  const attachmentsModal = useModal<Quotation>();
  const deleteConfirm = useModal<Quotation>();

  const quotesQuery = useQuery({
    queryKey: [
      'quotations',
      activeProjectId,
      { statusFilter, search: debouncedSearch, page: pagination.page, limit: pagination.limit },
    ],
    queryFn: () =>
      fetchQuotations({
        status: statusFilter,
        search: debouncedSearch.trim() || undefined,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: QuotationStatus }) =>
      updateQuotationStatus(id, status),
    onSuccess: () => {
      toast.success('Quotation status updated.');
      void queryClient.invalidateQueries({ queryKey: ['quotations'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update status')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteQuotation(id),
    onSuccess: () => {
      toast.success('Quotation deleted.');
      void queryClient.invalidateQueries({ queryKey: ['quotations'] });
      deleteConfirm.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete quotation')),
  });

  const handleDownloadPdf = async (q: Quotation) => {
    setDownloadingId(q.id);
    try {
      await downloadQuotationPdf(q.id, q.quoteNumber);
      toast.success(`Downloaded ${q.quoteNumber}.pdf`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to download PDF'));
    } finally {
      setDownloadingId(null);
    }
  };

  const canEdit = can('quotations.edit');
  const items = quotesQuery.data?.items ?? [];
  const meta = quotesQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };

  const columns = useMemo<DataTableColumn<Quotation>[]>(
    () => [
      {
        key: 'quoteNumber',
        header: 'Quote # / Client',
        render: (q) => (
          <div>
            <p className="font-semibold text-indigo-700 dark:text-indigo-400">
              {q.quoteNumber}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {q.customerName ?? q.leadName ?? q.dealTitle ?? 'Unlinked'} ·{' '}
              {q.itemCount ?? 0} item{q.itemCount === 1 ? '' : 's'}
            </p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (q) =>
          canEdit ? (
            <Dropdown
              ariaLabel={`Status for ${q.quoteNumber}`}
              size="sm"
              fullWidth={false}
              className="min-w-[125px]"
              minMenuWidth={140}
              value={q.status}
              onChange={(val) =>
                statusMutation.mutate({
                  id: q.id,
                  status: val as QuotationStatus,
                })
              }
              options={QUOTATION_STATUS_OPTIONS}
            />
          ) : (
            <StatusBadge label={q.status} tone={STATUS_TONE[q.status]} />
          ),
      },
      {
        key: 'totals',
        header: 'Subtotal / Tax / Total',
        align: 'right',
        render: (q) => (
          <div className="text-xs">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatCurrency(q.totalAmount)}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              Sub {formatCurrency(q.subtotal)} · GST {q.taxRate}%
            </p>
          </div>
        ),
      },
      {
        key: 'validUntil',
        header: 'Valid Until',
        render: (q) => (
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {q.validUntil ?? '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (q) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => attachmentsModal.open(q)}
              title="Attachments"
              aria-label={`Attachments for ${q.quoteNumber}`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <Can permission="quotations.export">
              <button
                type="button"
                onClick={() => void handleDownloadPdf(q)}
                disabled={downloadingId === q.id}
                title="Download PDF"
                aria-label={`Download PDF for ${q.quoteNumber}`}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingId === q.id ? '...' : 'PDF'}
              </button>
            </Can>
            <Can permission="quotations.edit">
              <button
                type="button"
                onClick={() => builderModal.open(q.id)}
                title="Edit quotation"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="quotations.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(q)}
                title="Delete quotation"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [attachmentsModal, builderModal, canEdit, deleteConfirm, downloadingId, statusMutation],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <FileText className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Quotations
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Build multi-line IQ POS hardware &amp; software quotes with server-verified totals and branded PDF downloads.
          </p>
        </div>

        <Can permission="quotations.create">
          <button
            type="button"
            onClick={() => builderModal.open(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Quotation
          </button>
        </Can>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            pagination.reset();
          }}
          placeholder="Search quote number, lead, customer..."
          label="Search quotations"
          className="min-w-[220px] flex-1"
        />
        <Dropdown
          ariaLabel="Filter by status"
          fullWidth={false}
          className="min-w-[155px]"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val as QuotationStatus | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...QUOTATION_STATUS_OPTIONS,
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        data={items}
        rowKey={(q) => q.id}
        isLoading={quotesQuery.isLoading}
        errorMessage={
          quotesQuery.isError
            ? getApiErrorMessage(quotesQuery.error, 'Failed to load quotations')
            : null
        }
        emptyTitle="No quotations created yet"
        emptyDescription="Create a quotation with line items and export a branded IQ POS PDF."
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

      <QuotationBuilderModal
        isOpen={builderModal.isOpen}
        editingQuotationId={builderModal.data ?? null}
        onClose={builderModal.close}
      />

      <QuotationAttachmentsModal
        quotation={attachmentsModal.isOpen ? (attachmentsModal.data ?? null) : null}
        onClose={attachmentsModal.close}
      />

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        onClose={deleteConfirm.close}
        onConfirm={() => {
          if (deleteConfirm.data) deleteMutation.mutate(deleteConfirm.data.id);
        }}
        title="Delete quotation?"
        description={`"${deleteConfirm.data?.quoteNumber ?? ''}" and all line items will be permanently removed.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
