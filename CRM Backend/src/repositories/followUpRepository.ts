import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

type DbExecutor = PoolConnection | typeof pool;

export interface FollowUpRow extends RowDataPacket {
  id: number;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  project_color: string | null;
  lead_id: number | null;
  lead_name: string | null;
  customer_id: number | null;
  customer_name: string | null;
  type: string;
  due_at: Date | string;
  status: string;
  notes: string | null;
  reminder_sent: number;
  assigned_to: number | null;
  assigned_to_name: string | null;
  created_by: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface TabCountsRow extends RowDataPacket {
  today_cnt: number;
  upcoming_cnt: number;
  overdue_cnt: number;
  completed_cnt: number;
}

export interface ListFollowUpsParams {
  tab: 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
  type?: string;
  search?: string;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}

export async function listFollowUps(params: ListFollowUpsParams) {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'f.project_id',
    ['f.assigned_to', 'f.created_by'],
  );

  const clauses: string[] = [scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.tab === 'today') {
    clauses.push("f.status = 'pending' AND DATE(f.due_at) = UTC_DATE()");
  } else if (params.tab === 'upcoming') {
    clauses.push("f.status = 'pending' AND DATE(f.due_at) > UTC_DATE()");
  } else if (params.tab === 'overdue') {
    clauses.push("f.status IN ('pending', 'missed') AND f.due_at < UTC_TIMESTAMP()");
  } else if (params.tab === 'completed') {
    clauses.push("f.status = 'completed'");
  }

  if (params.type) {
    clauses.push('f.type = ?');
    values.push(params.type);
  }
  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push('(f.notes LIKE ? OR l.business_name LIKE ? OR c.business_name LIKE ?)');
    values.push(like, like, like);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM follow_ups f
     LEFT JOIN leads l ON l.id = f.lead_id
     LEFT JOIN customers c ON c.id = f.customer_id
     ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [tabRows] = await pool.query<TabCountsRow[]>(
    `SELECT
       SUM(CASE WHEN f.status = 'pending' AND DATE(f.due_at) = UTC_DATE() THEN 1 ELSE 0 END) AS today_cnt,
       SUM(CASE WHEN f.status = 'pending' AND DATE(f.due_at) > UTC_DATE() THEN 1 ELSE 0 END) AS upcoming_cnt,
       SUM(CASE WHEN f.status IN ('pending', 'missed') AND f.due_at < UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS overdue_cnt,
       SUM(CASE WHEN f.status = 'completed' THEN 1 ELSE 0 END) AS completed_cnt
     FROM follow_ups f
     WHERE ${scope.sql}`,
    scope.params,
  );

  const [rows] = await pool.query<FollowUpRow[]>(
    `SELECT f.id, f.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            f.lead_id, l.business_name AS lead_name,
            f.customer_id, c.business_name AS customer_name,
            f.type, f.due_at, f.status, f.notes, f.reminder_sent,
            f.assigned_to, u.full_name AS assigned_to_name,
            f.created_by, f.created_at, f.updated_at
     FROM follow_ups f
     LEFT JOIN projects p ON p.id = f.project_id
     LEFT JOIN leads l ON l.id = f.lead_id
     LEFT JOIN customers c ON c.id = f.customer_id
     LEFT JOIN users u ON u.id = f.assigned_to
     ${whereSql}
     ORDER BY f.due_at ASC, f.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  const tc = tabRows[0];
  return {
    rows,
    total,
    tabCounts: {
      today: Number(tc?.today_cnt ?? 0),
      upcoming: Number(tc?.upcoming_cnt ?? 0),
      overdue: Number(tc?.overdue_cnt ?? 0),
      completed: Number(tc?.completed_cnt ?? 0),
    },
  };
}

export async function findFollowUpById(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
  executor: DbExecutor = pool,
): Promise<FollowUpRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'f.project_id',
    ['f.assigned_to', 'f.created_by'],
  );
  const [rows] = await executor.query<FollowUpRow[]>(
    `SELECT f.id, f.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            f.lead_id, l.business_name AS lead_name,
            f.customer_id, c.business_name AS customer_name,
            f.type, f.due_at, f.status, f.notes, f.reminder_sent,
            f.assigned_to, u.full_name AS assigned_to_name,
            f.created_by, f.created_at, f.updated_at
     FROM follow_ups f
     LEFT JOIN projects p ON p.id = f.project_id
     LEFT JOIN leads l ON l.id = f.lead_id
     LEFT JOIN customers c ON c.id = f.customer_id
     LEFT JOIN users u ON u.id = f.assigned_to
     WHERE f.id = ? AND ${scope.sql}
     LIMIT 1`,
    [id, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function insertFollowUp(data: {
  projectId: number;
  leadId: number | null;
  customerId: number | null;
  type: string;
  dueAt: string;
  notes: string | null;
  assignedTo: number;
  createdBy: number;
}): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO follow_ups (project_id, lead_id, customer_id, type, due_at, status, notes, reminder_sent, assigned_to, created_by)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, 0, ?, ?)`,
    [
      data.projectId,
      data.leadId,
      data.customerId,
      data.type,
      data.dueAt,
      data.notes,
      data.assignedTo,
      data.createdBy,
    ],
  );
  return Number(res.insertId);
}

export async function updateFollowUpFields(
  id: number,
  data: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await pool.query(`UPDATE follow_ups SET ${setSql} WHERE id = ?`, [
    ...values,
    id,
  ]);
}

export async function deleteFollowUpById(id: number): Promise<void> {
  await pool.query('DELETE FROM follow_ups WHERE id = ?', [id]);
}
