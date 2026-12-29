import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

type DbExecutor = PoolConnection | typeof pool;

export interface CustomerRow extends RowDataPacket {
  id: number;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  project_color: string | null;
  lead_id: number | null;
  business_name: string;
  store_type: string;
  outlet_count: number;
  contact_name: string;
  phone: string;
  email: string | null;
  billing_address: string | null;
  city: string | null;
  state: string | null;
  tax_id: string | null;
  pos_plan: string | null;
  status: string;
  account_owner_id: number | null;
  account_owner_name: string | null;
  created_by: number | null;
  created_by_name: string | null;
  lead_source: string | null;
  lead_created_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface LinkedDealRow extends RowDataPacket {
  id: number;
  title: string;
  stage: string;
  value: string | number;
  expected_close_date: Date | string | null;
}

interface LinkedCountsRow extends RowDataPacket {
  deals_count: number;
  follow_ups_count: number;
  meetings_count: number;
  quotations_count: number;
}

const CUSTOMER_SORT_COLUMNS: Record<string, string> = {
  createdAt: 'c.created_at',
  updatedAt: 'c.updated_at',
  businessName: 'c.business_name',
  outletCount: 'c.outlet_count',
  status: 'c.status',
};

export interface ListCustomersParams {
  search?: string;
  status?: string;
  storeType?: string;
  accountOwnerId?: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}

export async function listCustomers(params: ListCustomersParams): Promise<{
  rows: CustomerRow[];
  total: number;
}> {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'c.project_id',
    ['c.account_owner_id', 'c.created_by'],
  );
  const clauses: string[] = ['c.deleted_at IS NULL', scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push(
      '(c.business_name LIKE ? OR c.contact_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.city LIKE ? OR c.pos_plan LIKE ?)',
    );
    values.push(like, like, like, like, like, like);
  }
  if (params.status) {
    clauses.push('c.status = ?');
    values.push(params.status);
  }
  if (params.storeType) {
    clauses.push('c.store_type = ?');
    values.push(params.storeType);
  }
  if (params.accountOwnerId !== undefined) {
    clauses.push('c.account_owner_id = ?');
    values.push(params.accountOwnerId);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const sortCol = CUSTOMER_SORT_COLUMNS[params.sortBy] ?? 'c.created_at';
  const sortDir = params.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt FROM customers c ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [rows] = await pool.query<CustomerRow[]>(
    `SELECT c.id, c.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            c.lead_id, c.business_name, c.store_type, c.outlet_count,
            c.contact_name, c.phone, c.email, c.billing_address, c.city, c.state,
            c.tax_id, c.pos_plan, c.status,
            c.account_owner_id, o.full_name AS account_owner_name,
            c.created_by, cb.full_name AS created_by_name,
            l.source AS lead_source, l.created_at AS lead_created_at,
            c.created_at, c.updated_at
     FROM customers c
     LEFT JOIN projects p ON p.id = c.project_id
     LEFT JOIN users o ON o.id = c.account_owner_id
     LEFT JOIN users cb ON cb.id = c.created_by
     LEFT JOIN leads l ON l.id = c.lead_id
     ${whereSql}
     ORDER BY ${sortCol} ${sortDir}, c.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  return { rows, total };
}

export async function findCustomerById(
  customerId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
  executor: DbExecutor = pool,
): Promise<CustomerRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'c.project_id',
    ['c.account_owner_id', 'c.created_by'],
  );
  const [rows] = await executor.query<CustomerRow[]>(
    `SELECT c.id, c.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            c.lead_id, c.business_name, c.store_type, c.outlet_count,
            c.contact_name, c.phone, c.email, c.billing_address, c.city, c.state,
            c.tax_id, c.pos_plan, c.status,
            c.account_owner_id, o.full_name AS account_owner_name,
            c.created_by, cb.full_name AS created_by_name,
            l.source AS lead_source, l.created_at AS lead_created_at,
            c.created_at, c.updated_at
     FROM customers c
     LEFT JOIN projects p ON p.id = c.project_id
     LEFT JOIN users o ON o.id = c.account_owner_id
     LEFT JOIN users cb ON cb.id = c.created_by
     LEFT JOIN leads l ON l.id = c.lead_id
     WHERE c.id = ? AND c.deleted_at IS NULL AND ${scope.sql}
     LIMIT 1`,
    [customerId, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function getCustomerHistory(
  customerId: number,
  leadId: number | null,
): Promise<{
  counts: {
    deals: number;
    followUps: number;
    meetings: number;
    quotations: number;
  };
  recentDeals: Array<{
    id: number;
    title: string;
    stage: string;
    value: number;
    expectedCloseDate: string | null;
  }>;
}> {
  const matchSql = leadId
    ? '(customer_id = ? OR lead_id = ?)'
    : 'customer_id = ?';
  const matchParams = leadId ? [customerId, leadId] : [customerId];

  const [countRows] = await pool.query<LinkedCountsRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM deals WHERE ${matchSql}) AS deals_count,
       (SELECT COUNT(*) FROM follow_ups WHERE ${matchSql}) AS follow_ups_count,
       (SELECT COUNT(*) FROM meetings WHERE ${matchSql}) AS meetings_count,
       (SELECT COUNT(*) FROM quotations WHERE ${matchSql}) AS quotations_count`,
    [...matchParams, ...matchParams, ...matchParams, ...matchParams],
  );

  const [deals] = await pool.query<LinkedDealRow[]>(
    `SELECT id, title, stage, value, expected_close_date
     FROM deals
     WHERE ${matchSql}
     ORDER BY updated_at DESC
     LIMIT 10`,
    matchParams,
  );

  const c = countRows[0];
  return {
    counts: {
      deals: Number(c?.deals_count ?? 0),
      followUps: Number(c?.follow_ups_count ?? 0),
      meetings: Number(c?.meetings_count ?? 0),
      quotations: Number(c?.quotations_count ?? 0),
    },
    recentDeals: deals.map((d) => ({
      id: Number(d.id),
      title: d.title,
      stage: d.stage,
      value: Number(d.value),
      expectedCloseDate: d.expected_close_date
        ? d.expected_close_date instanceof Date
          ? d.expected_close_date.toISOString().slice(0, 10)
          : String(d.expected_close_date)
        : null,
    })),
  };
}

export async function insertCustomer(
  data: {
    projectId: number | null;
    leadId?: number | null;
    businessName: string;
    storeType: string;
    outletCount: number;
    contactName: string;
    phone: string;
    email: string | null;
    billingAddress: string | null;
    city: string | null;
    state: string | null;
    taxId: string | null;
    posPlan: string | null;
    status: string;
    accountOwnerId: number | null;
    createdBy: number;
  },
  executor: DbExecutor = pool,
): Promise<number> {
  const [result] = await executor.query<ResultSetHeader>(
    `INSERT INTO customers (
      project_id, lead_id, business_name, store_type, outlet_count, contact_name, phone,
      email, billing_address, city, state, tax_id, pos_plan, status,
      account_owner_id, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.projectId,
      data.leadId ?? null,
      data.businessName,
      data.storeType,
      data.outletCount,
      data.contactName,
      data.phone,
      data.email,
      data.billingAddress,
      data.city,
      data.state,
      data.taxId,
      data.posPlan,
      data.status,
      data.accountOwnerId,
      data.createdBy,
    ],
  );
  return Number(result.insertId);
}

export async function updateCustomerFields(
  customerId: number,
  data: Record<string, unknown>,
  executor: DbExecutor = pool,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await executor.query(`UPDATE customers SET ${setSql} WHERE id = ?`, [
    ...values,
    customerId,
  ]);
}

export async function softDeleteCustomer(
  customerId: number,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    'UPDATE customers SET deleted_at = UTC_TIMESTAMP() WHERE id = ?',
    [customerId],
  );
}
