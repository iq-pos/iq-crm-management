import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

type DbExecutor = PoolConnection | typeof pool;

export interface LeadRow extends RowDataPacket {
  id: number;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  project_color: string | null;
  business_name: string;
  store_type: string;
  outlet_count: number;
  contact_name: string;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  source: string;
  status: string;
  priority: string;
  estimated_value: string | number;
  notes: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  created_by: number | null;
  created_by_name: string | null;
  converted_customer_id: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

const LEAD_SORT_COLUMNS: Record<string, string> = {
  createdAt: 'l.created_at',
  updatedAt: 'l.updated_at',
  businessName: 'l.business_name',
  estimatedValue: 'l.estimated_value',
  status: 'l.status',
  priority: 'l.priority',
};

export interface ListLeadsParams {
  search?: string;
  status?: string;
  priority?: string;
  storeType?: string;
  assignedTo?: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}

export async function listLeads(params: ListLeadsParams): Promise<{
  rows: LeadRow[];
  total: number;
}> {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'l.project_id',
    ['l.assigned_to', 'l.created_by'],
  );
  const clauses: string[] = ['l.deleted_at IS NULL', scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push(
      '(l.business_name LIKE ? OR l.contact_name LIKE ? OR l.phone LIKE ? OR l.email LIKE ? OR l.city LIKE ?)',
    );
    values.push(like, like, like, like, like);
  }
  if (params.status) {
    clauses.push('l.status = ?');
    values.push(params.status);
  }
  if (params.priority) {
    clauses.push('l.priority = ?');
    values.push(params.priority);
  }
  if (params.storeType) {
    clauses.push('l.store_type = ?');
    values.push(params.storeType);
  }
  if (params.assignedTo !== undefined) {
    clauses.push('l.assigned_to = ?');
    values.push(params.assignedTo);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const sortCol = LEAD_SORT_COLUMNS[params.sortBy] ?? 'l.created_at';
  const sortDir = params.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt FROM leads l ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [rows] = await pool.query<LeadRow[]>(
    `SELECT l.id, l.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            l.business_name, l.store_type, l.outlet_count,
            l.contact_name, l.phone, l.email, l.city, l.state,
            l.source, l.status, l.priority, l.estimated_value, l.notes,
            l.assigned_to, a.full_name AS assigned_to_name,
            l.created_by, c.full_name AS created_by_name,
            l.converted_customer_id, l.created_at, l.updated_at
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN users a ON a.id = l.assigned_to
     LEFT JOIN users c ON c.id = l.created_by
     ${whereSql}
     ORDER BY ${sortCol} ${sortDir}, l.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  return { rows, total };
}

export async function findLeadById(
  leadId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
  executor: DbExecutor = pool,
): Promise<LeadRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'l.project_id',
    ['l.assigned_to', 'l.created_by'],
  );
  const [rows] = await executor.query<LeadRow[]>(
    `SELECT l.id, l.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            l.business_name, l.store_type, l.outlet_count,
            l.contact_name, l.phone, l.email, l.city, l.state,
            l.source, l.status, l.priority, l.estimated_value, l.notes,
            l.assigned_to, a.full_name AS assigned_to_name,
            l.created_by, c.full_name AS created_by_name,
            l.converted_customer_id, l.created_at, l.updated_at
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN users a ON a.id = l.assigned_to
     LEFT JOIN users c ON c.id = l.created_by
     WHERE l.id = ? AND l.deleted_at IS NULL AND ${scope.sql}
     LIMIT 1`,
    [leadId, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function lockLeadForConvert(
  leadId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  connection: PoolConnection,
): Promise<LeadRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'l.project_id',
    ['l.assigned_to', 'l.created_by'],
  );
  const [rows] = await connection.query<LeadRow[]>(
    `SELECT l.id, l.project_id, NULL AS project_code, NULL AS project_name, NULL AS project_color,
            l.business_name, l.store_type, l.outlet_count,
            l.contact_name, l.phone, l.email, l.city, l.state,
            l.source, l.status, l.priority, l.estimated_value, l.notes,
            l.assigned_to, NULL AS assigned_to_name,
            l.created_by, NULL AS created_by_name,
            l.converted_customer_id, l.created_at, l.updated_at
     FROM leads l
     WHERE l.id = ? AND l.deleted_at IS NULL AND ${scope.sql}
     LIMIT 1
     FOR UPDATE`,
    [leadId, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function insertLead(
  data: {
    projectId: number;
    businessName: string;
    storeType: string;
    outletCount: number;
    contactName: string;
    phone: string;
    email: string | null;
    city: string | null;
    state: string | null;
    source: string;
    status: string;
    priority: string;
    estimatedValue: number;
    notes: string | null;
    assignedTo: number | null;
    createdBy: number;
  },
  executor: DbExecutor = pool,
): Promise<number> {
  const [result] = await executor.query<ResultSetHeader>(
    `INSERT INTO leads (
      project_id, business_name, store_type, outlet_count, contact_name, phone, email,
      city, state, source, status, priority, estimated_value, notes,
      assigned_to, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.projectId,
      data.businessName,
      data.storeType,
      data.outletCount,
      data.contactName,
      data.phone,
      data.email,
      data.city,
      data.state,
      data.source,
      data.status,
      data.priority,
      data.estimatedValue,
      data.notes,
      data.assignedTo,
      data.createdBy,
    ],
  );
  return Number(result.insertId);
}

export async function updateLeadFields(
  leadId: number,
  data: Record<string, unknown>,
  executor: DbExecutor = pool,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;

  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await executor.query(`UPDATE leads SET ${setSql} WHERE id = ?`, [
    ...values,
    leadId,
  ]);
}

export async function softDeleteLead(
  leadId: number,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    'UPDATE leads SET deleted_at = UTC_TIMESTAMP() WHERE id = ?',
    [leadId],
  );
}
