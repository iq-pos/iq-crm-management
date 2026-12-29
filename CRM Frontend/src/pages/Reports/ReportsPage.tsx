import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import toast from 'react-hot-toast';
import { Can } from '../../components/common/Can.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { SmartTable } from '../../components/common/SmartTable.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  downloadReportCsv,
  fetchBugsReport,
  fetchLeadsReport,
  fetchSalesReport,
} from '../../services/analytics.service.ts';
import type {
  BugReportRow,
  LeadReportRow,
  SalesReportRow,
} from '../../types/analytics.ts';
import {
  BUG_PRIORITY_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  BUG_STATUS_OPTIONS,
} from '../../types/bug.ts';
import {
  formatCurrency,
  LEAD_STATUS_OPTIONS,
  STORE_TYPE_OPTIONS,
} from '../../types/crm.ts';
import { DEAL_STAGE_OPTIONS } from '../../types/operations.ts';

export function ReportsPage() {
  const { activeProjectId } = usePermissions();
  const [reportType, setReportType] = useState<'leads' | 'sales' | 'bugs'>('leads');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [storeType, setStoreType] = useState('');
  const [stage, setStage] = useState('');
  const [severity, setSeverity] = useState('');
  const [priority, setPriority] = useState('');
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'xlsx' | null>(null);

  const leadsReportQuery = useQuery({
    queryKey: ['report-leads', activeProjectId, { from, to, status, storeType }],
    queryFn: () => fetchLeadsReport({ from, to, status, storeType }),
    enabled: reportType === 'leads',
  });

  const salesReportQuery = useQuery({
    queryKey: ['report-sales', activeProjectId, { from, to, stage }],
    queryFn: () => fetchSalesReport({ from, to, stage }),
    enabled: reportType === 'sales',
  });

  const bugsReportQuery = useQuery({
    queryKey: ['report-bugs', activeProjectId, { from, to, status, severity, priority }],
    queryFn: () => fetchBugsReport({ from, to, status, severity, priority }),
    enabled: reportType === 'bugs',
  });

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExportingFormat(format);
    try {
      await downloadReportCsv({
        type: reportType,
        format,
        from,
        to,
        status: reportType === 'leads' || reportType === 'bugs' ? status : undefined,
        storeType: reportType === 'leads' ? storeType : undefined,
        stage: reportType === 'sales' ? stage : undefined,
        severity: reportType === 'bugs' ? severity : undefined,
        priority: reportType === 'bugs' ? priority : undefined,
      });
      toast.success(`Exported ${reportType} report (.${format}).`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to export report'));
    } finally {
      setExportingFormat(null);
    }
  };

  const leadColumns = useMemo<ColumnDef<LeadReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'businessName',
        header: 'Business',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {row.original.businessName}
            </p>
            <p className="text-xs text-slate-500">
              {row.original.projectCode ? `${row.original.projectCode} · ` : ''}
              {row.original.contactName} · {row.original.phone}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'storeType',
        header: 'Store Type',
        cell: ({ getValue }) => <span className="capitalize">{String(getValue())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const s = row.original.status;
          return (
            <StatusBadge
              label={s}
              tone={s === 'won' ? 'emerald' : s === 'lost' ? 'rose' : 'indigo'}
            />
          );
        },
      },
      {
        accessorKey: 'priority',
        header: 'Priority',
        cell: ({ getValue }) => <span className="capitalize">{String(getValue())}</span>,
      },
      {
        accessorKey: 'estimatedValue',
        header: 'Est. Value',
        cell: ({ row }) => formatCurrency(row.original.estimatedValue),
      },
      {
        accessorKey: 'assignedToName',
        header: 'Rep',
        cell: ({ row }) => row.original.assignedToName ?? '—',
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => row.original.createdAt.slice(0, 10),
      },
    ],
    [],
  );

  const salesColumns = useMemo<ColumnDef<SalesReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Deal',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {row.original.title}
            </p>
            <p className="text-xs text-slate-500">
              {row.original.projectCode ? `${row.original.projectCode} · ` : ''}
              {row.original.accountName ?? 'Unlinked'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'stage',
        header: 'Stage',
        cell: ({ row }) => {
          const st = row.original.stage;
          return (
            <StatusBadge
              label={st.replace('_', ' ')}
              tone={st === 'closed_won' ? 'emerald' : st === 'closed_lost' ? 'rose' : 'amber'}
            />
          );
        },
      },
      {
        accessorKey: 'value',
        header: 'Value',
        cell: ({ row }) => (
          <span className="font-semibold">{formatCurrency(row.original.value)}</span>
        ),
      },
      {
        accessorKey: 'expectedCloseDate',
        header: 'Close Target',
        cell: ({ row }) => row.original.expectedCloseDate ?? '—',
      },
      {
        accessorKey: 'assignedToName',
        header: 'Owner',
        cell: ({ row }) => row.original.assignedToName ?? '—',
      },
    ],
    [],
  );

  const bugColumns = useMemo<ColumnDef<BugReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'bugCode',
        header: 'Bug',
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
              {row.original.bugCode} · {row.original.projectCode}
            </p>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              {row.original.title}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'severity',
        header: 'Severity',
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.severity}
            tone={
              row.original.severity === 'critical'
                ? 'rose'
                : row.original.severity === 'high'
                  ? 'amber'
                  : 'indigo'
            }
          />
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.status.replace('_', ' ')}
            tone={
              row.original.status === 'resolved' || row.original.status === 'closed'
                ? 'emerald'
                : 'rose'
            }
          />
        ),
      },
      {
        accessorKey: 'environment',
        header: 'Environment',
        cell: ({ getValue }) => <span className="capitalize">{String(getValue())}</span>,
      },
      {
        accessorKey: 'assignedToName',
        header: 'Assignee',
        cell: ({ row }) => row.original.assignedToName ?? 'Unassigned',
      },
      {
        accessorKey: 'createdAt',
        header: 'Reported',
        cell: ({ row }) => row.original.createdAt.slice(0, 10),
      },
    ],
    [],
  );

  const inputClass =
    'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <BarChart3 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Project-scoped reports with column toggles, formula-safe CSV export, and Excel (.xlsx) downloads.
          </p>
        </div>

        <Can permission="reports.export">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-4 w-4" />
              {exportingFormat === 'csv' ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('xlsx')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exportingFormat === 'xlsx' ? 'Exporting...' : 'Export Excel (.xlsx)'}
            </button>
          </div>
        </Can>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['leads', 'sales', 'bugs'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setReportType(t);
              setStatus('');
            }}
            className={`rounded-xl px-4 py-2 text-sm font-medium capitalize transition ${
              reportType === t
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {t} Report
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </div>

        {reportType === 'leads' ? (
          <>
            <div className="min-w-[165px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
              <Dropdown
                ariaLabel="Filter leads by status"
                searchable={LEAD_STATUS_OPTIONS.length > 5}
                value={status}
                onChange={setStatus}
                options={[
                  { value: '', label: 'All statuses' },
                  ...LEAD_STATUS_OPTIONS,
                ]}
              />
            </div>
            <div className="min-w-[175px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">Store Type</label>
              <Dropdown
                ariaLabel="Filter leads by store type"
                searchable={STORE_TYPE_OPTIONS.length > 5}
                value={storeType}
                onChange={setStoreType}
                options={[
                  { value: '', label: 'All store types' },
                  ...STORE_TYPE_OPTIONS,
                ]}
              />
            </div>
          </>
        ) : reportType === 'sales' ? (
          <div className="min-w-[175px]">
            <label className="mb-1 block text-xs font-medium text-slate-500">Stage</label>
            <Dropdown
              ariaLabel="Filter sales by stage"
              searchable={DEAL_STAGE_OPTIONS.length > 5}
              value={stage}
              onChange={setStage}
              options={[
                { value: '', label: 'All stages' },
                ...DEAL_STAGE_OPTIONS,
              ]}
            />
          </div>
        ) : (
          <>
            <div className="min-w-[165px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
              <Dropdown
                ariaLabel="Filter bugs by status"
                searchable={BUG_STATUS_OPTIONS.length > 5}
                value={status}
                onChange={setStatus}
                options={[
                  { value: '', label: 'All statuses' },
                  ...BUG_STATUS_OPTIONS,
                ]}
              />
            </div>
            <div className="min-w-[165px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">Severity</label>
              <Dropdown
                ariaLabel="Filter bugs by severity"
                value={severity}
                onChange={setSeverity}
                options={[
                  { value: '', label: 'All severities' },
                  ...BUG_SEVERITY_OPTIONS,
                ]}
              />
            </div>
            <div className="min-w-[165px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">Priority</label>
              <Dropdown
                ariaLabel="Filter bugs by priority"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: '', label: 'All priorities' },
                  ...BUG_PRIORITY_OPTIONS,
                ]}
              />
            </div>
          </>
        )}
      </div>

      {/* Summary Cards + SmartTable */}
      {reportType === 'leads' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Leads</p>
              <p className="mt-1 text-2xl font-bold">{leadsReportQuery.data?.summary.totalRecords ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Won Leads</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{leadsReportQuery.data?.summary.wonCount ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Estimated Value</p>
              <p className="mt-1 text-2xl font-bold">
                {formatCurrency(leadsReportQuery.data?.summary.totalEstimatedValue ?? 0)}
              </p>
            </div>
          </div>

          <SmartTable
            columns={leadColumns}
            data={leadsReportQuery.data?.items ?? []}
            isLoading={leadsReportQuery.isLoading}
            errorMessage={
              leadsReportQuery.isError
                ? getApiErrorMessage(leadsReportQuery.error, 'Failed to load leads report')
                : null
            }
          />
        </>
      ) : reportType === 'sales' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Deals</p>
              <p className="mt-1 text-2xl font-bold">{salesReportQuery.data?.summary.totalDeals ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Pipeline Value</p>
              <p className="mt-1 text-2xl font-bold">
                {formatCurrency(salesReportQuery.data?.summary.totalPipelineValue ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Won Revenue</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {formatCurrency(salesReportQuery.data?.summary.wonRevenue ?? 0)}
              </p>
            </div>
          </div>

          <SmartTable
            columns={salesColumns}
            data={salesReportQuery.data?.items ?? []}
            isLoading={salesReportQuery.isLoading}
            errorMessage={
              salesReportQuery.isError
                ? getApiErrorMessage(salesReportQuery.error, 'Failed to load sales report')
                : null
            }
          />
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Bugs</p>
              <p className="mt-1 text-2xl font-bold">{bugsReportQuery.data?.summary.totalBugs ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Open Bugs</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">{bugsReportQuery.data?.summary.openCount ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Critical Severity</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">{bugsReportQuery.data?.summary.criticalCount ?? 0}</p>
            </div>
          </div>

          <SmartTable
            columns={bugColumns}
            data={bugsReportQuery.data?.items ?? []}
            isLoading={bugsReportQuery.isLoading}
            errorMessage={
              bugsReportQuery.isError
                ? getApiErrorMessage(bugsReportQuery.error, 'Failed to load bugs report')
                : null
            }
          />
        </>
      )}
    </div>
  );
}
