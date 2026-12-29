import { useState, useTransition } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpRight,
  Bug,
  Handshake,
  LayoutDashboard,
  TrendingUp,
  Trophy,
  UserPlus,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CardSkeleton, Skeleton } from '../../components/common/Skeleton.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { useTheme } from '../../hooks/useTheme.ts';
import {
  fetchDashboardCharts,
  fetchDashboardSummary,
} from '../../services/analytics.service.ts';
import type { DashboardRange } from '../../types/analytics.ts';
import { formatCurrency } from '../../types/crm.ts';

const RANGE_OPTIONS: Array<{ value: DashboardRange; label: string }> = [
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '90 Days' },
  { value: '6m', label: '6 Months' },
  { value: '1y', label: '1 Year' },
  { value: 'all', label: 'All Time' },
];

const PIE_COLORS = ['#6366F1', '#8B5CF6', '#F59E0B', '#10B981', '#06B6D4', '#EF4444'];

export function DashboardPage() {
  const { isDark } = useTheme();
  const { can, activeProjectId } = usePermissions();
  const [range, setRange] = useState<DashboardRange>('6m');
  const [isPending, startTransition] = useTransition();

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', range, activeProjectId],
    queryFn: () => fetchDashboardSummary(range),
  });

  const chartsQuery = useQuery({
    queryKey: ['dashboard-charts', range, activeProjectId],
    queryFn: () => fetchDashboardCharts(range),
  });

  const handleRangeChange = (next: DashboardRange) => {
    startTransition(() => {
      setRange(next);
    });
  };

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    color: isDark ? '#F1F5F9' : '#0F172A',
    borderRadius: '12px',
    fontSize: '12px',
  };

  const s = summaryQuery.data;
  const c = chartsQuery.data;

  const kpis = [
    {
      label: 'Total Leads',
      value: s ? s.totalLeads : 0,
      sub: `${s?.wonLeads ?? 0} won`,
      icon: UserPlus,
      tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
    },
    {
      label: 'Conversion Rate',
      value: `${s?.conversionRate ?? 0}%`,
      sub: 'Leads → Won',
      icon: TrendingUp,
      tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    },
    {
      label: 'Active Deals Value',
      value: formatCurrency(s?.activeDealsValue ?? 0),
      sub: `${s?.activeDealsCount ?? 0} open deals`,
      icon: Handshake,
      tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    },
    {
      label: 'Won Revenue',
      value: formatCurrency(s?.wonRevenue ?? 0),
      sub: `${s?.wonDealsCount ?? 0} closed won`,
      icon: ArrowUpRight,
      tone: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400',
    },
    {
      label: 'Overdue Follow-ups',
      value: s?.overdueFollowUps ?? 0,
      sub: `${s?.totalCustomers ?? 0} total customers`,
      icon: AlertCircle,
      tone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
    },
    ...(can('bugs.view')
      ? [
          {
            label: 'Open Bugs',
            value: s?.openBugs ?? 0,
            sub: `${s?.criticalOpenBugs ?? 0} critical open`,
            icon: Bug,
            tone: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <LayoutDashboard className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Sales Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live metrics scoped to your account permissions and data access level.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleRangeChange(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                range === opt.value
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      {summaryQuery.isLoading ? (
        <CardSkeleton count={can('bugs.view') ? 6 : 5} />
      ) : (
        <div
          className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${
            can('bugs.view') ? 'xl:grid-cols-6' : 'xl:grid-cols-5'
          } ${isPending ? 'opacity-70' : 'opacity-100'}`}
        >
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <div className={`rounded-xl p-2 ${kpi.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {kpi.value}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {kpi.sub}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Lead Funnel by Status
          </h2>
          <div className="mt-4 h-72">
            {chartsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c?.funnel ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="status" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Leads" fill="#6366F1" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Monthly Lead &amp; Conversion Trend
          </h2>
          <div className="mt-4 h-72">
            {chartsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={c?.monthlyTrend ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="month" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="totalLeads"
                    name="Total Leads"
                    stroke="#6366F1"
                    fill="#6366F1"
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="wonLeads"
                    name="Won"
                    stroke="#10B981"
                    fill="#10B981"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Deal Value by Stage
          </h2>
          <div className="mt-4 h-72">
            {chartsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (c?.dealStages ?? []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No deals found in this range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={c?.dealStages ?? []}
                    dataKey="totalValue"
                    nameKey="stage"
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    label={({ name }) => String(name ?? '').replace('_', ' ')}
                  >
                    {(c?.dealStages ?? []).map((entry, idx) => (
                      <Cell
                        key={entry.stage}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0))}
                    contentStyle={tooltipStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Leaderboard only returned for Super Admin / `all` scope */}
        {c?.leaderboard && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Trophy className="h-4 w-4 text-amber-500" />
              Sales Rep Leaderboard
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-sm dark:divide-slate-800">
                <thead className="text-left text-xs text-slate-500 uppercase dark:text-slate-400">
                  <tr>
                    <th className="pb-2.5">Rep</th>
                    <th className="pb-2.5 text-center">Leads</th>
                    <th className="pb-2.5 text-center">Won Deals</th>
                    <th className="pb-2.5 text-right">Won Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {c.leaderboard.map((rep, idx) => (
                    <tr key={rep.userId}>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge
                            label={`#${idx + 1}`}
                            tone={idx === 0 ? 'amber' : 'slate'}
                          />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {rep.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500">{rep.roleName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 text-center text-slate-700 dark:text-slate-300">
                        {rep.leadsCount}
                      </td>
                      <td className="py-2.5 text-center text-slate-700 dark:text-slate-300">
                        {rep.wonDeals}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(rep.wonRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {can('bugs.view') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Bug className="h-4 w-4 text-rose-500" />
            Open Bugs by Severity
          </h2>
          <div className="mt-4 h-64">
            {chartsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (c?.bugsBySeverity ?? []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No open bugs in this project scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c?.bugsBySeverity ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="severity" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Open Bugs" radius={[8, 8, 0, 0]}>
                    {(c?.bugsBySeverity ?? []).map((entry) => (
                      <Cell
                        key={entry.severity}
                        fill={
                          entry.severity === 'critical'
                            ? '#EF4444'
                            : entry.severity === 'high'
                              ? '#F59E0B'
                              : entry.severity === 'medium'
                                ? '#6366F1'
                                : '#64748B'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
