import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  buildProjectClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

export interface BugRow extends RowDataPacket {
  id: number;
  bug_code: string;
  project_id: number;
  project_code: string;
  project_name: string;
  project_color: string;
  customer_id: number | null;
  customer_name: string | null;
  lead_id: number | null;
  lead_name: string | null;
  title: string;
  description: string | null;
  steps_to_reproduce: string | null;
  expected_behavior: string | null;
  actual_behavior: string | null;
  environment: string;
  module_area: string | null;
  severity: string;
  priority: string;
  status: string;
  reported_by: number | null;
  reported_by_name: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  resolved_at: Date | string | null;
  closed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  comments_count?: number;
  attachments_count?: number;
}

export interface BugCommentRow extends RowDataPacket {
  id: number;
  bug_id: number;
  author_id: number | null;
  author_name: string | null;
  comment: string;
  is_internal: number;
  created_at: Date | string;
}

export interface BugAttachmentRow extends RowDataPacket {
  id: number;
  bug_id: number;
  stored_name: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  created_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface StatusCountRow extends RowDataPacket {
  status: string;
  cnt: number;
}

interface LastCodeRow extends RowDataPacket {
  bug_code: string;
}

export async function generateNextBugCode(
  projectId: number,
  projectCode: string,
  conn: PoolConnection,
): Promise<string> {
  const prefix = `${projectCode.toUpperCase()}-BUG-`;
  const [rows] = await conn.query<LastCodeRow[]>(
    `SELECT bug_code FROM bugs
     WHERE project_id = ? AND bug_code LIKE ?
     ORDER BY id DESC
     LIMIT 1
     FOR UPDATE`,
    [projectId, `${prefix}%`],
  );

  let next = 1;
  const last = rows[0]?.bug_code;
  if (last) {
    const parsed = Number.parseInt(last.slice(prefix.length), 10);
    if (!Number.isNaN(parsed)) next = parsed + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

export async function listBugs(params: {
  search?: string;
  status?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  assignedTo?: number;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}) {
  const filter = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'b.project_id',
    ['b.assigned_to', 'b.reported_by'],
  );

  const clauses: string[] = ['b.deleted_at IS NULL', filter.sql];
  const values: unknown[] = [...filter.params];

  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push('(b.bug_code LIKE ? OR b.title LIKE ? OR b.module_area LIKE ?)');
    values.push(like, like, like);
  }
  if (params.status) {
    clauses.push('b.status = ?');
    values.push(params.status);
  }
  if (params.severity) {
    clauses.push('b.severity = ?');
    values.push(params.severity);
  }
  if (params.priority) {
    clauses.push('b.priority = ?');
    values.push(params.priority);
  }
  if (params.environment) {
    clauses.push('b.environment = ?');
    values.push(params.environment);
  }
  if (params.assignedTo !== undefined) {
    clauses.push('b.assigned_to = ?');
    values.push(params.assignedTo);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const offset = (params.page - 1) * params.limit;

  const [[countRows], [statusRows], [rows]] = await Promise.all([
    pool.query<CountRow[]>(`SELECT COUNT(*) AS cnt FROM bugs b ${whereSql}`, values),
    pool.query<StatusCountRow[]>(
      `SELECT b.status, COUNT(*) AS cnt FROM bugs b WHERE b.deleted_at IS NULL AND ${filter.sql} GROUP BY b.status`,
      filter.params,
    ),
    pool.query<BugRow[]>(
      `SELECT b.*,
              p.code AS project_code, p.name AS project_name, p.color AS project_color,
              c.business_name AS customer_name,
              l.business_name AS lead_name,
              rep.full_name AS reported_by_name,
              asg.full_name AS assigned_to_name,
              (SELECT COUNT(*) FROM bug_comments bc WHERE bc.bug_id = b.id) AS comments_count,
              (SELECT COUNT(*) FROM bug_attachments ba WHERE ba.bug_id = b.id) AS attachments_count
       FROM bugs b
       INNER JOIN projects p ON p.id = b.project_id
       LEFT JOIN customers c ON c.id = b.customer_id
       LEFT JOIN leads l ON l.id = b.lead_id
       LEFT JOIN users rep ON rep.id = b.reported_by
       LEFT JOIN users asg ON asg.id = b.assigned_to
       ${whereSql}
       ORDER BY FIELD(b.severity, 'critical', 'high', 'medium', 'low'), b.id DESC
       LIMIT ? OFFSET ?`,
      [...values, params.limit, offset],
    ),
  ]);

  return {
    rows,
    total: Number(countRows[0]?.cnt ?? 0),
    statusSummary: statusRows.map((s) => ({ status: s.status, count: Number(s.cnt) })),
  };
}

export async function findBugById(
  bugId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
): Promise<BugRow | null> {
  const filter = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'b.project_id',
    ['b.assigned_to', 'b.reported_by'],
  );
  const [rows] = await pool.query<BugRow[]>(
    `SELECT b.*,
            p.code AS project_code, p.name AS project_name, p.color AS project_color,
            c.business_name AS customer_name,
            l.business_name AS lead_name,
            rep.full_name AS reported_by_name,
            asg.full_name AS assigned_to_name
     FROM bugs b
     INNER JOIN projects p ON p.id = b.project_id
     LEFT JOIN customers c ON c.id = b.customer_id
     LEFT JOIN leads l ON l.id = b.lead_id
     LEFT JOIN users rep ON rep.id = b.reported_by
     LEFT JOIN users asg ON asg.id = b.assigned_to
     WHERE b.id = ? AND b.deleted_at IS NULL AND ${filter.sql}
     LIMIT 1`,
    [bugId, ...filter.params],
  );
  return rows[0] ?? null;
}

export async function insertBug(
  data: {
    bugCode: string;
    projectId: number;
    customerId: number | null;
    leadId: number | null;
    title: string;
    description: string | null;
    stepsToReproduce: string | null;
    expectedBehavior: string | null;
    actualBehavior: string | null;
    environment: string;
    moduleArea: string | null;
    severity: string;
    priority: string;
    reportedBy: number;
    assignedTo: number | null;
  },
  conn: PoolConnection,
): Promise<number> {
  const [res] = await conn.query<ResultSetHeader>(
    `INSERT INTO bugs (
       bug_code, project_id, customer_id, lead_id, title, description,
       steps_to_reproduce, expected_behavior, actual_behavior,
       environment, module_area, severity, priority, status,
       reported_by, assigned_to
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    [
      data.bugCode,
      data.projectId,
      data.customerId,
      data.leadId,
      data.title,
      data.description,
      data.stepsToReproduce,
      data.expectedBehavior,
      data.actualBehavior,
      data.environment,
      data.moduleArea,
      data.severity,
      data.priority,
      data.reportedBy,
      data.assignedTo,
    ],
  );
  return Number(res.insertId);
}

export async function updateBugFields(
  bugId: number,
  data: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await pool.query(`UPDATE bugs SET ${setSql} WHERE id = ?`, [...values, bugId]);
}

export async function softDeleteBug(bugId: number): Promise<void> {
  await pool.query('UPDATE bugs SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [
    bugId,
  ]);
}

export async function listBugComments(bugId: number) {
  const [rows] = await pool.query<BugCommentRow[]>(
    `SELECT bc.id, bc.bug_id, bc.author_id, u.full_name AS author_name,
            bc.comment, bc.is_internal, bc.created_at
     FROM bug_comments bc
     LEFT JOIN users u ON u.id = bc.author_id
     WHERE bc.bug_id = ?
     ORDER BY bc.id ASC`,
    [bugId],
  );
  return rows;
}

export async function insertBugComment(
  bugId: number,
  authorId: number,
  comment: string,
  isInternal: boolean,
): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO bug_comments (bug_id, author_id, comment, is_internal)
     VALUES (?, ?, ?, ?)`,
    [bugId, authorId, comment, isInternal ? 1 : 0],
  );
  return Number(res.insertId);
}

export async function listBugAttachments(bugId: number) {
  const [rows] = await pool.query<BugAttachmentRow[]>(
    `SELECT ba.id, ba.bug_id, ba.stored_name, ba.original_name, ba.mime_type,
            ba.size_bytes, ba.uploaded_by, u.full_name AS uploaded_by_name, ba.created_at
     FROM bug_attachments ba
     LEFT JOIN users u ON u.id = ba.uploaded_by
     WHERE ba.bug_id = ?
     ORDER BY ba.id DESC`,
    [bugId],
  );
  return rows;
}

export async function findBugAttachment(bugId: number, attachmentId: number) {
  const [rows] = await pool.query<BugAttachmentRow[]>(
    `SELECT ba.id, ba.bug_id, ba.stored_name, ba.original_name, ba.mime_type,
            ba.size_bytes, ba.uploaded_by, u.full_name AS uploaded_by_name, ba.created_at
     FROM bug_attachments ba
     LEFT JOIN users u ON u.id = ba.uploaded_by
     WHERE ba.id = ? AND ba.bug_id = ?
     LIMIT 1`,
    [attachmentId, bugId],
  );
  return rows[0] ?? null;
}

export async function insertBugAttachment(data: {
  bugId: number;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: number;
}): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO bug_attachments (bug_id, stored_name, original_name, mime_type, size_bytes, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      data.bugId,
      data.storedName,
      data.originalName,
      data.mimeType,
      data.sizeBytes,
      data.uploadedBy,
    ],
  );
  return Number(res.insertId);
}

export async function deleteBugAttachmentById(bugId: number, attachmentId: number) {
  await pool.query('DELETE FROM bug_attachments WHERE id = ? AND bug_id = ?', [
    attachmentId,
    bugId,
  ]);
}

export async function getBugSummaryForDashboard(
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const filter = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'project_id',
    ['assigned_to', 'reported_by'],
  );
  const projOnly = buildProjectClause(projectContext, 'project_id');
  const [severityRows] = await pool.query<RowDataPacket[]>(
    `SELECT severity, COUNT(*) AS cnt
     FROM bugs
     WHERE deleted_at IS NULL AND status IN ('open', 'in_progress', 'in_review', 'reopened') AND ${filter.sql}
     GROUP BY severity`,
    filter.params,
  );
  const [counts] = await pool.query<RowDataPacket[]>(
    `SELECT
       SUM(CASE WHEN status IN ('open', 'in_progress', 'in_review', 'reopened') THEN 1 ELSE 0 END) AS open_bugs,
       SUM(CASE WHEN severity = 'critical' AND status IN ('open', 'in_progress', 'in_review', 'reopened') THEN 1 ELSE 0 END) AS critical_open_bugs
     FROM bugs
     WHERE deleted_at IS NULL AND ${filter.sql}`,
    filter.params,
  );
  return {
    openBugs: Number(counts[0]?.open_bugs ?? 0),
    criticalOpenBugs: Number(counts[0]?.critical_open_bugs ?? 0),
    bySeverity: severityRows.map((r) => ({
      severity: String(r.severity),
      count: Number(r.cnt),
    })),
  };
}
