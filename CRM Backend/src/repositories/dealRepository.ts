import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

export interface DealRow extends RowDataPacket {
  id: number;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  project_color: string | null;
  title: string;
  lead_id: number | null;
  lead_name: string | null;
  customer_id: number | null;
  customer_name: string | null;
  stage: string;
  value: string | number;
  expected_close_date: Date | string | null;
  position: number;
  assigned_to: number | null;
  assigned_to_name: string | null;
  created_by: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface StageSummaryRow extends RowDataPacket {
  stage: string;
  cnt: number;
  total_value: string | number;
}

export interface ListDealsParams {
  stage?: string;
  assignedTo?: number;
  search?: string;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}

export async function listDeals(params: ListDealsParams) {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'd.project_id',
    ['d.assigned_to', 'd.created_by'],
  );
  const clauses: string[] = [scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.stage) {
    clauses.push('d.stage = ?');
    values.push(params.stage);
  }
  if (params.assignedTo !== undefined) {
    clauses.push('d.assigned_to = ?');
    values.push(params.assignedTo);
  }
  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push('(d.title LIKE ? OR l.business_name LIKE ? OR c.business_name LIKE ?)');
    values.push(like, like, like);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM deals d
     LEFT JOIN leads l ON l.id = d.lead_id
     LEFT JOIN customers c ON c.id = d.customer_id
     ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [stageRows] = await pool.query<StageSummaryRow[]>(
    `SELECT d.stage, COUNT(*) AS cnt, COALESCE(SUM(d.value), 0) AS total_value
     FROM deals d
     WHERE ${scope.sql}
     GROUP BY d.stage`,
    scope.params,
  );

  const [rows] = await pool.query<DealRow[]>(
    `SELECT d.id, d.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            d.title, d.lead_id, l.business_name AS lead_name,
            d.customer_id, c.business_name AS customer_name,
            d.stage, d.value, d.expected_close_date, d.position,
            d.assigned_to, u.full_name AS assigned_to_name,
            d.created_by, d.created_at, d.updated_at
     FROM deals d
     LEFT JOIN projects p ON p.id = d.project_id
     LEFT JOIN leads l ON l.id = d.lead_id
     LEFT JOIN customers c ON c.id = d.customer_id
     LEFT JOIN users u ON u.id = d.assigned_to
     ${whereSql}
     ORDER BY d.updated_at DESC, d.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  return {
    rows,
    total,
    stageSummary: stageRows.map((s) => ({
      stage: s.stage,
      count: Number(s.cnt),
      totalValue: Number(s.total_value),
    })),
  };
}

export async function findDealById(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
): Promise<DealRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'd.project_id',
    ['d.assigned_to', 'd.created_by'],
  );
  const [rows] = await pool.query<DealRow[]>(
    `SELECT d.id, d.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            d.title, d.lead_id, l.business_name AS lead_name,
            d.customer_id, c.business_name AS customer_name,
            d.stage, d.value, d.expected_close_date, d.position,
            d.assigned_to, u.full_name AS assigned_to_name,
            d.created_by, d.created_at, d.updated_at
     FROM deals d
     LEFT JOIN projects p ON p.id = d.project_id
     LEFT JOIN leads l ON l.id = d.lead_id
     LEFT JOIN customers c ON c.id = d.customer_id
     LEFT JOIN users u ON u.id = d.assigned_to
     WHERE d.id = ? AND ${scope.sql}
     LIMIT 1`,
    [id, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function insertDeal(data: {
  projectId: number;
  title: string;
  leadId: number | null;
  customerId: number | null;
  stage: string;
  value: number;
  expectedCloseDate: string | null;
  assignedTo: number;
  createdBy: number;
}): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO deals (project_id, title, lead_id, customer_id, stage, value, expected_close_date, position, assigned_to, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      data.projectId,
      data.title,
      data.leadId,
      data.customerId,
      data.stage,
      data.value,
      data.expectedCloseDate,
      data.assignedTo,
      data.createdBy,
    ],
  );
  return Number(res.insertId);
}

export async function updateDealFields(
  id: number,
  data: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await pool.query(`UPDATE deals SET ${setSql} WHERE id = ?`, [...values, id]);
}

export async function deleteDealById(id: number): Promise<void> {
  await pool.query('DELETE FROM deals WHERE id = ?', [id]);
}
