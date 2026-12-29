import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ComputedQuotationLine } from '../services/quotationPdfService.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

type DbExecutor = PoolConnection | typeof pool;

export interface QuotationRow extends RowDataPacket {
  id: number;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  project_color: string | null;
  quote_number: string;
  lead_id: number | null;
  lead_name: string | null;
  lead_contact: string | null;
  lead_phone: string | null;
  lead_email: string | null;
  lead_city: string | null;
  customer_id: number | null;
  customer_name: string | null;
  customer_contact: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_city: string | null;
  deal_id: number | null;
  deal_title: string | null;
  subtotal: string | number;
  discount_amount: string | number;
  tax_rate: string | number;
  tax_amount: string | number;
  total_amount: string | number;
  status: string;
  valid_until: Date | string | null;
  terms: string | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  item_count?: number;
}

export interface QuotationItemRow extends RowDataPacket {
  id: number;
  quotation_id: number;
  item_name: string;
  category: string;
  quantity: string | number;
  unit_price: string | number;
  line_total: string | number;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface LastQuoteRow extends RowDataPacket {
  quote_number: string;
}

export async function generateNextQuoteNumber(
  conn: PoolConnection,
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `QT-${year}-`;

  const [rows] = await conn.query<LastQuoteRow[]>(
    `SELECT quote_number
     FROM quotations
     WHERE quote_number LIKE ?
     ORDER BY id DESC
     LIMIT 1
     FOR UPDATE`,
    [`${prefix}%`],
  );

  let nextSeq = 1;
  const latest = rows[0]?.quote_number;
  if (latest) {
    const suffix = latest.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (!Number.isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export async function listQuotations(params: {
  status?: string;
  search?: string;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}) {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'q.project_id',
    ['q.created_by', 'l.assigned_to', 'c.account_owner_id'],
  );
  const clauses: string[] = [scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.status) {
    clauses.push('q.status = ?');
    values.push(params.status);
  }
  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push(
      '(q.quote_number LIKE ? OR l.business_name LIKE ? OR c.business_name LIKE ? OR d.title LIKE ?)',
    );
    values.push(like, like, like, like);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM quotations q
     LEFT JOIN leads l ON l.id = q.lead_id
     LEFT JOIN customers c ON c.id = q.customer_id
     LEFT JOIN deals d ON d.id = q.deal_id
     ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [rows] = await pool.query<QuotationRow[]>(
    `SELECT q.id, q.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            q.quote_number,
            q.lead_id, l.business_name AS lead_name, l.contact_name AS lead_contact, l.phone AS lead_phone, l.email AS lead_email, l.city AS lead_city,
            q.customer_id, c.business_name AS customer_name, c.contact_name AS customer_contact, c.phone AS customer_phone, c.email AS customer_email, c.city AS customer_city,
            q.deal_id, d.title AS deal_title,
            q.subtotal, q.discount_amount, q.tax_rate, q.tax_amount, q.total_amount,
            q.status, q.valid_until, q.terms,
            q.created_by, u.full_name AS created_by_name,
            q.created_at, q.updated_at,
            (SELECT COUNT(*) FROM quotation_items qi WHERE qi.quotation_id = q.id) AS item_count
     FROM quotations q
     LEFT JOIN projects p ON p.id = q.project_id
     LEFT JOIN leads l ON l.id = q.lead_id
     LEFT JOIN customers c ON c.id = q.customer_id
     LEFT JOIN deals d ON d.id = q.deal_id
     LEFT JOIN users u ON u.id = q.created_by
     ${whereSql}
     ORDER BY q.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  return { rows, total };
}

export async function findQuotationById(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
  executor: DbExecutor = pool,
): Promise<{ header: QuotationRow; items: QuotationItemRow[] } | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'q.project_id',
    ['q.created_by', 'l.assigned_to', 'c.account_owner_id'],
  );
  const [rows] = await executor.query<QuotationRow[]>(
    `SELECT q.id, q.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            q.quote_number,
            q.lead_id, l.business_name AS lead_name, l.contact_name AS lead_contact, l.phone AS lead_phone, l.email AS lead_email, l.city AS lead_city,
            q.customer_id, c.business_name AS customer_name, c.contact_name AS customer_contact, c.phone AS customer_phone, c.email AS customer_email, c.city AS customer_city,
            q.deal_id, d.title AS deal_title,
            q.subtotal, q.discount_amount, q.tax_rate, q.tax_amount, q.total_amount,
            q.status, q.valid_until, q.terms,
            q.created_by, u.full_name AS created_by_name,
            q.created_at, q.updated_at
     FROM quotations q
     LEFT JOIN projects p ON p.id = q.project_id
     LEFT JOIN leads l ON l.id = q.lead_id
     LEFT JOIN customers c ON c.id = q.customer_id
     LEFT JOIN deals d ON d.id = q.deal_id
     LEFT JOIN users u ON u.id = q.created_by
     WHERE q.id = ? AND ${scope.sql}
     LIMIT 1`,
    [id, ...scope.params],
  );

  const header = rows[0];
  if (!header) return null;

  const [items] = await executor.query<QuotationItemRow[]>(
    `SELECT id, quotation_id, item_name, category, quantity, unit_price, line_total
     FROM quotation_items
     WHERE quotation_id = ?
     ORDER BY id ASC`,
    [id],
  );

  return { header, items };
}

export async function insertQuotationHeader(
  data: {
    projectId: number;
    quoteNumber: string;
    leadId: number | null;
    customerId: number | null;
    dealId: number | null;
    subtotal: number;
    discountAmount: number;
    taxRate: number;
    taxAmount: number;
    totalAmount: number;
    status: string;
    validUntil: string | null;
    terms: string | null;
    createdBy: number;
  },
  connection: PoolConnection,
): Promise<number> {
  const [res] = await connection.query<ResultSetHeader>(
    `INSERT INTO quotations (
       project_id, quote_number, lead_id, customer_id, deal_id,
       subtotal, discount_amount, tax_rate, tax_amount, total_amount,
       status, valid_until, terms, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.projectId,
      data.quoteNumber,
      data.leadId,
      data.customerId,
      data.dealId,
      data.subtotal,
      data.discountAmount,
      data.taxRate,
      data.taxAmount,
      data.totalAmount,
      data.status,
      data.validUntil,
      data.terms,
      data.createdBy,
    ],
  );
  return Number(res.insertId);
}

export async function replaceQuotationItems(
  quotationId: number,
  items: ComputedQuotationLine[],
  connection: PoolConnection,
): Promise<void> {
  await connection.query('DELETE FROM quotation_items WHERE quotation_id = ?', [
    quotationId,
  ]);
  for (const item of items) {
    await connection.query(
      `INSERT INTO quotation_items (quotation_id, item_name, category, quantity, unit_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        quotationId,
        item.itemName,
        item.category,
        item.quantity,
        item.unitPrice,
        item.lineTotal,
      ],
    );
  }
}

export async function updateQuotationFields(
  id: number,
  data: Record<string, unknown>,
  executor: DbExecutor = pool,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await executor.query(`UPDATE quotations SET ${setSql} WHERE id = ?`, [
    ...values,
    id,
  ]);
}

export async function deleteQuotationById(id: number): Promise<void> {
  await pool.query('DELETE FROM quotations WHERE id = ?', [id]);
}
