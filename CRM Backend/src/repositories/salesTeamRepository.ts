import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectClause,
  buildScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

export interface SalesTeamRow extends RowDataPacket {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role_slug: string;
  role_name: string;
  data_scope: string;
  is_active: number;
  assigned_leads_count: number;
  converted_leads_count: number;
  open_deals_count: number;
  won_deals_value: string | number;
  pending_follow_ups_count: number;
  completed_follow_ups_count: number;
  customers_count: number;
  open_bugs_count: number;
}

export interface RepOptionRow extends RowDataPacket {
  id: number;
  full_name: string;
  role_name: string;
  role_slug: string;
}

/**
 * Returns minimal safe assignee dropdown options for non-Super-Admin users
 * scoped to the active project when one is selected.
 */
export async function listActiveRepOptions(
  projectContext?: ProjectRequestContext,
): Promise<RepOptionRow[]> {
  if (projectContext && projectContext.projectId !== null) {
    const [rows] = await pool.query<RepOptionRow[]>(
      `SELECT u.id, u.full_name, r.name AS role_name, r.slug AS role_slug
       FROM project_users pu
       INNER JOIN users u ON u.id = pu.user_id
       INNER JOIN roles r ON r.id = pu.project_role_id
       WHERE pu.project_id = ? AND pu.is_active = 1 AND u.is_active = 1
       ORDER BY u.full_name ASC`,
      [projectContext.projectId],
    );
    return rows;
  }

  const [rows] = await pool.query<RepOptionRow[]>(
    `SELECT u.id, u.full_name, r.name AS role_name, r.slug AS role_slug
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.is_active = 1
     ORDER BY u.full_name ASC`,
  );
  return rows;
}

/**
 * Uses pre-aggregated LEFT JOIN derived tables with GROUP BY so lead, deal,
 * follow-up, customer, and bug counts never multiply across joins.
 */
export async function listSalesTeamMetrics(
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
): Promise<SalesTeamRow[]> {
  const scope = buildScopeClause(scopeFilter, ['u.id']);
  const proj = buildProjectClause(projectContext, 'project_id');
  const activeProjJoin =
    projectContext && projectContext.projectId !== null
      ? 'INNER JOIN project_users pu ON pu.user_id = u.id AND pu.project_id = ? AND pu.is_active = 1'
      : '';
  const activeProjRoleSelect =
    projectContext && projectContext.projectId !== null
      ? 'pr.slug AS role_slug, pr.name AS role_name, pu.project_data_scope AS data_scope,'
      : 'r.slug AS role_slug, r.name AS role_name, u.data_scope,';
  const activeProjRoleJoin =
    projectContext && projectContext.projectId !== null
      ? 'INNER JOIN roles pr ON pr.id = pu.project_role_id'
      : 'INNER JOIN roles r ON r.id = u.role_id';

  const joinParams: unknown[] =
    projectContext && projectContext.projectId !== null
      ? [projectContext.projectId]
      : [];

  const [rows] = await pool.query<SalesTeamRow[]>(
    `SELECT
       u.id,
       u.full_name,
       u.email,
       u.phone,
       ${activeProjRoleSelect}
       u.is_active,
       COALESCE(l_stats.assigned_leads_count, 0) AS assigned_leads_count,
       COALESCE(l_stats.converted_leads_count, 0) AS converted_leads_count,
       COALESCE(d_stats.open_deals_count, 0) AS open_deals_count,
       COALESCE(d_stats.won_deals_value, 0) AS won_deals_value,
       COALESCE(f_stats.pending_follow_ups_count, 0) AS pending_follow_ups_count,
       COALESCE(f_stats.completed_follow_ups_count, 0) AS completed_follow_ups_count,
       COALESCE(c_stats.customers_count, 0) AS customers_count,
       COALESCE(b_stats.open_bugs_count, 0) AS open_bugs_count
     FROM users u
     ${activeProjJoin}
     ${activeProjRoleJoin}
     LEFT JOIN (
       SELECT
         assigned_to,
         COUNT(*) AS assigned_leads_count,
         SUM(CASE WHEN status = 'won' OR converted_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS converted_leads_count
       FROM leads
       WHERE deleted_at IS NULL AND assigned_to IS NOT NULL AND ${proj.sql}
       GROUP BY assigned_to
     ) l_stats ON l_stats.assigned_to = u.id
     LEFT JOIN (
       SELECT
         assigned_to,
         SUM(CASE WHEN stage NOT IN ('closed_won', 'closed_lost') THEN 1 ELSE 0 END) AS open_deals_count,
         SUM(CASE WHEN stage = 'closed_won' THEN value ELSE 0 END) AS won_deals_value
       FROM deals
       WHERE assigned_to IS NOT NULL AND ${proj.sql}
       GROUP BY assigned_to
     ) d_stats ON d_stats.assigned_to = u.id
     LEFT JOIN (
       SELECT
         assigned_to,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_follow_ups_count,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_follow_ups_count
       FROM follow_ups
       WHERE assigned_to IS NOT NULL AND ${proj.sql}
       GROUP BY assigned_to
     ) f_stats ON f_stats.assigned_to = u.id
     LEFT JOIN (
       SELECT
         account_owner_id,
         COUNT(*) AS customers_count
       FROM customers
       WHERE deleted_at IS NULL AND account_owner_id IS NOT NULL AND ${proj.sql}
       GROUP BY account_owner_id
     ) c_stats ON c_stats.account_owner_id = u.id
     LEFT JOIN (
       SELECT
         assigned_to,
         COUNT(*) AS open_bugs_count
       FROM bugs
       WHERE deleted_at IS NULL
         AND status IN ('open', 'in_progress', 'in_review', 'reopened')
         AND assigned_to IS NOT NULL
         AND ${proj.sql}
       GROUP BY assigned_to
     ) b_stats ON b_stats.assigned_to = u.id
     WHERE ${scope.sql}
     ORDER BY u.is_active DESC, u.full_name ASC`,
    [
      ...joinParams,
      ...proj.params,
      ...proj.params,
      ...proj.params,
      ...proj.params,
      ...proj.params,
      ...scope.params,
    ],
  );

  return rows;
}
