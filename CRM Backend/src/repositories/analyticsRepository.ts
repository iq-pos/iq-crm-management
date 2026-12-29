import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  buildProjectClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

export type DashboardRange = '30d' | '90d' | '6m' | '1y' | 'all';

function getDateFilterSql(range: DashboardRange, column: string): string {
  switch (range) {
    case '30d':
      return `${column} >= DATE_SUB(UTC_DATE(), INTERVAL 30 DAY)`;
    case '90d':
      return `${column} >= DATE_SUB(UTC_DATE(), INTERVAL 90 DAY)`;
    case '6m':
      return `${column} >= DATE_SUB(UTC_DATE(), INTERVAL 6 MONTH)`;
    case '1y':
      return `${column} >= DATE_SUB(UTC_DATE(), INTERVAL 1 YEAR)`;
    case 'all':
    default:
      return '1 = 1';
  }
}

interface LeadSummaryRow extends RowDataPacket {
  total_leads: number;
  won_leads: number;
}

interface DealSummaryRow extends RowDataPacket {
  active_deals_count: number;
  active_deals_value: string | number;
  won_deals_count: number;
  won_revenue: string | number;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface FunnelRow extends RowDataPacket {
  status: string;
  cnt: number;
}

interface DealStageRow extends RowDataPacket {
  stage: string;
  cnt: number;
  total_value: string | number;
}

interface TrendRow extends RowDataPacket {
  month: string;
  total_leads: number;
  won_leads: number;
}

interface LeaderboardRow extends RowDataPacket {
  user_id: number;
  full_name: string;
  role_name: string;
  leads_count: number;
  won_leads: number;
  won_deals: number;
  won_revenue: string | number;
}

interface BugSummaryRow extends RowDataPacket {
  open_bugs: number;
  critical_open_bugs: number;
}

interface BugSeverityRow extends RowDataPacket {
  severity: string;
  cnt: number;
}

export async function getDashboardSummaryData(
  range: DashboardRange,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const leadScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'created_by',
  ]);
  const dealScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'created_by',
  ]);
  const fuScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'created_by',
  ]);
  const custScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'account_owner_id',
    'created_by',
  ]);
  const bugScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'reported_by',
  ]);

  const leadDateSql = getDateFilterSql(range, 'created_at');
  const dealDateSql = getDateFilterSql(range, 'created_at');
  const custDateSql = getDateFilterSql(range, 'created_at');

  const [[leadStats], [dealStats], [overdueRows], [custRows], [bugStats]] =
    await Promise.all([
      pool.query<LeadSummaryRow[]>(
        `SELECT
           COUNT(*) AS total_leads,
           SUM(CASE WHEN status = 'won' OR converted_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS won_leads
         FROM leads
         WHERE deleted_at IS NULL AND ${leadDateSql} AND ${leadScope.sql}`,
        leadScope.params,
      ),
      pool.query<DealSummaryRow[]>(
        `SELECT
           SUM(CASE WHEN stage NOT IN ('closed_won', 'closed_lost') THEN 1 ELSE 0 END) AS active_deals_count,
           COALESCE(SUM(CASE WHEN stage NOT IN ('closed_won', 'closed_lost') THEN value ELSE 0 END), 0) AS active_deals_value,
           SUM(CASE WHEN stage = 'closed_won' THEN 1 ELSE 0 END) AS won_deals_count,
           COALESCE(SUM(CASE WHEN stage = 'closed_won' THEN value ELSE 0 END), 0) AS won_revenue
         FROM deals
         WHERE ${dealDateSql} AND ${dealScope.sql}`,
        dealScope.params,
      ),
      pool.query<CountRow[]>(
        `SELECT COUNT(*) AS cnt
         FROM follow_ups
         WHERE status IN ('pending', 'missed') AND due_at < UTC_TIMESTAMP() AND ${fuScope.sql}`,
        fuScope.params,
      ),
      pool.query<CountRow[]>(
        `SELECT COUNT(*) AS cnt
         FROM customers
         WHERE deleted_at IS NULL AND ${custDateSql} AND ${custScope.sql}`,
        custScope.params,
      ),
      pool.query<BugSummaryRow[]>(
        `SELECT
           SUM(CASE WHEN status IN ('open', 'in_progress', 'in_review', 'reopened') THEN 1 ELSE 0 END) AS open_bugs,
           SUM(CASE WHEN severity = 'critical' AND status IN ('open', 'in_progress', 'in_review', 'reopened') THEN 1 ELSE 0 END) AS critical_open_bugs
         FROM bugs
         WHERE deleted_at IS NULL AND ${bugScope.sql}`,
        bugScope.params,
      ),
    ]);

  const totalLeads = Number(leadStats[0]?.total_leads ?? 0);
  const wonLeads = Number(leadStats[0]?.won_leads ?? 0);
  const conversionRate =
    totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 1000) / 10 : 0;

  return {
    range,
    totalLeads,
    wonLeads,
    conversionRate,
    activeDealsCount: Number(dealStats[0]?.active_deals_count ?? 0),
    activeDealsValue: Number(dealStats[0]?.active_deals_value ?? 0),
    wonDealsCount: Number(dealStats[0]?.won_deals_count ?? 0),
    wonRevenue: Number(dealStats[0]?.won_revenue ?? 0),
    overdueFollowUps: Number(overdueRows[0]?.cnt ?? 0),
    totalCustomers: Number(custRows[0]?.cnt ?? 0),
    openBugs: Number(bugStats[0]?.open_bugs ?? 0),
    criticalOpenBugs: Number(bugStats[0]?.critical_open_bugs ?? 0),
  };
}

export async function getDashboardChartsData(
  range: DashboardRange,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const leadScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'created_by',
  ]);
  const dealScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'created_by',
  ]);
  const bugScope = buildProjectAndScopeClause(projectContext, scopeFilter, 'project_id', [
    'assigned_to',
    'reported_by',
  ]);
  const leadDateSql = getDateFilterSql(range, 'created_at');
  const dealDateSql = getDateFilterSql(range, 'created_at');

  const [funnelRows, stageRows, trendRows, bugSeverityRows] = await Promise.all([
    pool.query<FunnelRow[]>(
      `SELECT status, COUNT(*) AS cnt
       FROM leads
       WHERE deleted_at IS NULL AND ${leadDateSql} AND ${leadScope.sql}
       GROUP BY status`,
      leadScope.params,
    ),
    pool.query<DealStageRow[]>(
      `SELECT stage, COUNT(*) AS cnt, COALESCE(SUM(value), 0) AS total_value
       FROM deals
       WHERE ${dealDateSql} AND ${dealScope.sql}
       GROUP BY stage`,
      dealScope.params,
    ),
    pool.query<TrendRow[]>(
      `SELECT
         DATE_FORMAT(created_at, '%Y-%m') AS month,
         COUNT(*) AS total_leads,
         SUM(CASE WHEN status = 'won' OR converted_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS won_leads
       FROM leads
       WHERE deleted_at IS NULL AND ${leadDateSql} AND ${leadScope.sql}
       GROUP BY DATE_FORMAT(created_at, '%Y-%m')
       ORDER BY month ASC`,
      leadScope.params,
    ),
    pool.query<BugSeverityRow[]>(
      `SELECT severity, COUNT(*) AS cnt
       FROM bugs
       WHERE deleted_at IS NULL
         AND status IN ('open', 'in_progress', 'in_review', 'reopened')
         AND ${bugScope.sql}
       GROUP BY severity`,
      bugScope.params,
    ),
  ]);

  let leaderboard: Array<{
    userId: number;
    fullName: string;
    roleName: string;
    leadsCount: number;
    wonLeads: number;
    wonDeals: number;
    wonRevenue: number;
  }> | null = null;

  // Leaderboard visible only to `all` scope users
  if (!scopeFilter || scopeFilter.scope === 'all') {
    const projFilter = buildProjectClause(projectContext, 'project_id');
    const userJoinSql =
      projectContext && projectContext.projectId !== null
        ? 'INNER JOIN project_users pu ON pu.user_id = u.id AND pu.project_id = ? AND pu.is_active = 1'
        : '';
    const lbParams: unknown[] = [];
    if (projectContext && projectContext.projectId !== null) {
      lbParams.push(projectContext.projectId);
    }

    const [lbRows] = await pool.query<LeaderboardRow[]>(
      `SELECT
         u.id AS user_id,
         u.full_name,
         r.name AS role_name,
         COALESCE(l_agg.leads_count, 0) AS leads_count,
         COALESCE(l_agg.won_leads, 0) AS won_leads,
         COALESCE(d_agg.won_deals, 0) AS won_deals,
         COALESCE(d_agg.won_revenue, 0) AS won_revenue
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       ${userJoinSql}
       LEFT JOIN (
         SELECT assigned_to,
                COUNT(*) AS leads_count,
                SUM(CASE WHEN status = 'won' OR converted_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS won_leads
         FROM leads
         WHERE deleted_at IS NULL AND ${leadDateSql} AND assigned_to IS NOT NULL AND ${projFilter.sql}
         GROUP BY assigned_to
       ) l_agg ON l_agg.assigned_to = u.id
       LEFT JOIN (
         SELECT assigned_to,
                COUNT(*) AS won_deals,
                COALESCE(SUM(value), 0) AS won_revenue
         FROM deals
         WHERE stage = 'closed_won' AND ${dealDateSql} AND assigned_to IS NOT NULL AND ${projFilter.sql}
         GROUP BY assigned_to
       ) d_agg ON d_agg.assigned_to = u.id
       WHERE u.is_active = 1
       ORDER BY won_revenue DESC, won_leads DESC, u.full_name ASC
       LIMIT 10`,
      [...lbParams, ...projFilter.params, ...projFilter.params],
    );

    leaderboard = lbRows.map((row) => ({
      userId: Number(row.user_id),
      fullName: row.full_name,
      roleName: row.role_name,
      leadsCount: Number(row.leads_count),
      wonLeads: Number(row.won_leads),
      wonDeals: Number(row.won_deals),
      wonRevenue: Number(row.won_revenue),
    }));
  }

  return {
    range,
    funnel: funnelRows[0].map((r) => ({
      status: r.status,
      count: Number(r.cnt),
    })),
    dealStages: stageRows[0].map((r) => ({
      stage: r.stage,
      count: Number(r.cnt),
      totalValue: Number(r.total_value),
    })),
    monthlyTrend: trendRows[0].map((r) => ({
      month: r.month,
      totalLeads: Number(r.total_leads),
      wonLeads: Number(r.won_leads),
    })),
    bugsBySeverity: bugSeverityRows[0].map((r) => ({
      severity: r.severity,
      count: Number(r.cnt),
    })),
    leaderboard,
  };
}

interface ReportLeadRow extends RowDataPacket {
  id: number;
  project_code: string | null;
  project_name: string | null;
  business_name: string;
  store_type: string;
  contact_name: string;
  phone: string;
  city: string | null;
  source: string;
  status: string;
  priority: string;
  estimated_value: string | number;
  assigned_to_name: string | null;
  created_at: Date | string;
}

interface ReportDealRow extends RowDataPacket {
  id: number;
  project_code: string | null;
  project_name: string | null;
  title: string;
  account_name: string | null;
  stage: string;
  value: string | number;
  expected_close_date: Date | string | null;
  assigned_to_name: string | null;
  created_at: Date | string;
}

interface ReportBugRow extends RowDataPacket {
  id: number;
  bug_code: string;
  project_code: string;
  project_name: string;
  title: string;
  severity: string;
  priority: string;
  status: string;
  environment: string;
  module_area: string | null;
  reported_by_name: string | null;
  assigned_to_name: string | null;
  created_at: Date | string;
}

export async function getLeadsReportRows(
  filters: {
    from?: string;
    to?: string;
    status?: string;
    storeType?: string;
  },
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'l.project_id',
    ['l.assigned_to', 'l.created_by'],
  );
  const clauses: string[] = ['l.deleted_at IS NULL', scope.sql];
  const params: unknown[] = [...scope.params];

  if (filters.from) {
    clauses.push('DATE(l.created_at) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    clauses.push('DATE(l.created_at) <= ?');
    params.push(filters.to);
  }
  if (filters.status) {
    clauses.push('l.status = ?');
    params.push(filters.status);
  }
  if (filters.storeType) {
    clauses.push('l.store_type = ?');
    params.push(filters.storeType);
  }

  const [rows] = await pool.query<ReportLeadRow[]>(
    `SELECT l.id, p.code AS project_code, p.name AS project_name,
            l.business_name, l.store_type, l.contact_name, l.phone,
            l.city, l.source, l.status, l.priority, l.estimated_value,
            u.full_name AS assigned_to_name, l.created_at
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE ${clauses.join(' AND ')}
     ORDER BY l.created_at DESC
     LIMIT 1000`,
    params,
  );

  return rows.map((r) => ({
    id: Number(r.id),
    projectCode: r.project_code,
    projectName: r.project_name,
    businessName: r.business_name,
    storeType: r.store_type,
    contactName: r.contact_name,
    phone: r.phone,
    city: r.city,
    source: r.source,
    status: r.status,
    priority: r.priority,
    estimatedValue: Number(r.estimated_value),
    assignedToName: r.assigned_to_name,
    createdAt:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : new Date(r.created_at).toISOString(),
  }));
}

export async function getSalesReportRows(
  filters: {
    from?: string;
    to?: string;
    stage?: string;
  },
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'd.project_id',
    ['d.assigned_to', 'd.created_by'],
  );
  const clauses: string[] = [scope.sql];
  const params: unknown[] = [...scope.params];

  if (filters.from) {
    clauses.push('DATE(d.created_at) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    clauses.push('DATE(d.created_at) <= ?');
    params.push(filters.to);
  }
  if (filters.stage) {
    clauses.push('d.stage = ?');
    params.push(filters.stage);
  }

  const [rows] = await pool.query<ReportDealRow[]>(
    `SELECT d.id, p.code AS project_code, p.name AS project_name, d.title,
            COALESCE(c.business_name, l.business_name) AS account_name,
            d.stage, d.value, d.expected_close_date,
            u.full_name AS assigned_to_name, d.created_at
     FROM deals d
     LEFT JOIN projects p ON p.id = d.project_id
     LEFT JOIN customers c ON c.id = d.customer_id
     LEFT JOIN leads l ON l.id = d.lead_id
     LEFT JOIN users u ON u.id = d.assigned_to
     WHERE ${clauses.join(' AND ')}
     ORDER BY d.created_at DESC
     LIMIT 1000`,
    params,
  );

  return rows.map((r) => ({
    id: Number(r.id),
    projectCode: r.project_code,
    projectName: r.project_name,
    title: r.title,
    accountName: r.account_name,
    stage: r.stage,
    value: Number(r.value),
    expectedCloseDate: r.expected_close_date
      ? r.expected_close_date instanceof Date
        ? r.expected_close_date.toISOString().slice(0, 10)
        : String(r.expected_close_date).slice(0, 10)
      : null,
    assignedToName: r.assigned_to_name,
    createdAt:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : new Date(r.created_at).toISOString(),
  }));
}

export async function getBugsReportRows(
  filters: {
    from?: string;
    to?: string;
    status?: string;
    severity?: string;
    priority?: string;
  },
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'b.project_id',
    ['b.assigned_to', 'b.reported_by'],
  );
  const clauses: string[] = ['b.deleted_at IS NULL', scope.sql];
  const params: unknown[] = [...scope.params];

  if (filters.from) {
    clauses.push('DATE(b.created_at) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    clauses.push('DATE(b.created_at) <= ?');
    params.push(filters.to);
  }
  if (filters.status) {
    clauses.push('b.status = ?');
    params.push(filters.status);
  }
  if (filters.severity) {
    clauses.push('b.severity = ?');
    params.push(filters.severity);
  }
  if (filters.priority) {
    clauses.push('b.priority = ?');
    params.push(filters.priority);
  }

  const [rows] = await pool.query<ReportBugRow[]>(
    `SELECT b.id, b.bug_code, p.code AS project_code, p.name AS project_name,
            b.title, b.severity, b.priority, b.status, b.environment, b.module_area,
            rep.full_name AS reported_by_name, asg.full_name AS assigned_to_name,
            b.created_at
     FROM bugs b
     INNER JOIN projects p ON p.id = b.project_id
     LEFT JOIN users rep ON rep.id = b.reported_by
     LEFT JOIN users asg ON asg.id = b.assigned_to
     WHERE ${clauses.join(' AND ')}
     ORDER BY b.created_at DESC
     LIMIT 1000`,
    params,
  );

  return rows.map((r) => ({
    id: Number(r.id),
    bugCode: r.bug_code,
    projectCode: r.project_code,
    projectName: r.project_name,
    title: r.title,
    severity: r.severity,
    priority: r.priority,
    status: r.status,
    environment: r.environment,
    moduleArea: r.module_area,
    reportedByName: r.reported_by_name,
    assignedToName: r.assigned_to_name,
    createdAt:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : new Date(r.created_at).toISOString(),
  }));
}
