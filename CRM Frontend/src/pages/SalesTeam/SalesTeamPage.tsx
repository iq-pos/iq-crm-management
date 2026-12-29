import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { UsersRound } from 'lucide-react';
import { SmartTable } from '../../components/common/SmartTable.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { fetchSalesTeam } from '../../services/crm.service.ts';
import { formatCurrency, type SalesTeamMember } from '../../types/crm.ts';

export function SalesTeamPage() {
  const { activeProjectId } = usePermissions();
  const teamQuery = useQuery({
    queryKey: ['sales-team', activeProjectId],
    queryFn: fetchSalesTeam,
  });

  const members = teamQuery.data;

  const totals = useMemo(
    () =>
      (members ?? []).reduce(
        (acc, m) => ({
          leads: acc.leads + m.assignedLeadsCount,
          openDeals: acc.openDeals + m.openDealsCount,
          wonValue: acc.wonValue + m.wonDealsValue,
          completedFollowUps: acc.completedFollowUps + m.completedFollowUpsCount,
        }),
        { leads: 0, openDeals: 0, wonValue: 0, completedFollowUps: 0 },
      ),
    [members],
  );

  const columns = useMemo<ColumnDef<SalesTeamMember, unknown>[]>(
    () => [
      {
        accessorKey: 'fullName',
        header: 'Team Member',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {m.fullName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {m.email}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'roleName',
        header: 'Role',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge
                label={m.roleName}
                tone={m.roleSlug === 'super_admin' ? 'indigo' : 'slate'}
              />
              {!m.isActive && <StatusBadge label="Inactive" tone="rose" />}
            </div>
          );
        },
      },
      {
        accessorKey: 'assignedLeadsCount',
        header: 'Leads (Won)',
        cell: ({ row }) => (
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {row.original.assignedLeadsCount}{' '}
            <span className="text-xs text-emerald-600 dark:text-emerald-400">
              ({row.original.convertedLeadsCount})
            </span>
          </span>
        ),
      },
      {
        accessorKey: 'openDealsCount',
        header: 'Open Deals',
        cell: ({ getValue }) => (
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {String(getValue())}
          </span>
        ),
      },
      {
        accessorKey: 'wonDealsValue',
        header: 'Won Revenue',
        cell: ({ row }) => (
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(row.original.wonDealsValue)}
          </span>
        ),
      },
      {
        accessorKey: 'completedFollowUpsCount',
        header: 'Follow-ups',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="text-emerald-600 dark:text-emerald-400">
              {row.original.completedFollowUpsCount} done
            </span>{' '}
            / {row.original.pendingFollowUpsCount} pending
          </span>
        ),
      },
      {
        accessorKey: 'customersCount',
        header: 'Customers',
        cell: ({ getValue }) => (
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {String(getValue())}
          </span>
        ),
      },
      {
        accessorKey: 'openBugsCount',
        header: 'Open Bugs',
        cell: ({ row }) => (
          <span className="font-medium text-rose-600 dark:text-rose-400">
            {row.original.openBugsCount ?? 0}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
          <UsersRound className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          Sales Team
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sortable team directory with column visibility toggles powered by TanStack Table.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Assigned Leads', value: totals.leads },
          { label: 'Open Pipeline Deals', value: totals.openDeals },
          { label: 'Won Deals Revenue', value: formatCurrency(totals.wonValue) },
          { label: 'Completed Follow-ups', value: totals.completedFollowUps },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <SmartTable
        columns={columns}
        data={members ?? []}
        isLoading={teamQuery.isLoading}
        errorMessage={
          teamQuery.isError
            ? getApiErrorMessage(teamQuery.error, 'Failed to load sales team')
            : null
        }
        emptyTitle="No team members visible"
        emptyDescription="Team metrics are scoped to your assigned data scope."
      />
    </div>
  );
}
