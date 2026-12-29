import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { ProjectRequestContext } from '../types/auth.js';
import {
  buildProjectAndScopeClause,
  type DataScopeFilter,
} from '../utils/scopeHelper.js';

export interface MeetingRow extends RowDataPacket {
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
  scheduled_at: Date | string;
  duration_mins: number;
  mode: string;
  location_or_link: string | null;
  status: string;
  notes: string | null;
  host_id: number | null;
  host_name: string | null;
  created_by: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

export interface ListMeetingsParams {
  status?: string;
  mode?: string;
  search?: string;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}

export async function listMeetings(params: ListMeetingsParams) {
  const scope = buildProjectAndScopeClause(
    params.projectContext,
    params.scopeFilter,
    'm.project_id',
    ['m.host_id', 'm.created_by'],
  );
  const clauses: string[] = [scope.sql];
  const values: unknown[] = [...scope.params];

  if (params.status) {
    clauses.push('m.status = ?');
    values.push(params.status);
  }
  if (params.mode) {
    clauses.push('m.mode = ?');
    values.push(params.mode);
  }
  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push(
      '(m.title LIKE ? OR m.location_or_link LIKE ? OR l.business_name LIKE ? OR c.business_name LIKE ?)',
    );
    values.push(like, like, like, like);
  }

  const whereSql = `WHERE ${clauses.join(' AND ')}`;
  const offset = (params.page - 1) * params.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM meetings m
     LEFT JOIN leads l ON l.id = m.lead_id
     LEFT JOIN customers c ON c.id = m.customer_id
     ${whereSql}`,
    values,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [rows] = await pool.query<MeetingRow[]>(
    `SELECT m.id, m.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            m.title, m.lead_id, l.business_name AS lead_name,
            m.customer_id, c.business_name AS customer_name,
            m.scheduled_at, m.duration_mins, m.mode, m.location_or_link,
            m.status, m.notes, m.host_id, u.full_name AS host_name,
            m.created_by, m.created_at, m.updated_at
     FROM meetings m
     LEFT JOIN projects p ON p.id = m.project_id
     LEFT JOIN leads l ON l.id = m.lead_id
     LEFT JOIN customers c ON c.id = m.customer_id
     LEFT JOIN users u ON u.id = m.host_id
     ${whereSql}
     ORDER BY m.scheduled_at DESC, m.id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, offset],
  );

  return { rows, total };
}

export async function findMeetingById(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
): Promise<MeetingRow | null> {
  const scope = buildProjectAndScopeClause(
    projectContext,
    scopeFilter,
    'm.project_id',
    ['m.host_id', 'm.created_by'],
  );
  const [rows] = await pool.query<MeetingRow[]>(
    `SELECT m.id, m.project_id, p.code AS project_code, p.name AS project_name, p.color AS project_color,
            m.title, m.lead_id, l.business_name AS lead_name,
            m.customer_id, c.business_name AS customer_name,
            m.scheduled_at, m.duration_mins, m.mode, m.location_or_link,
            m.status, m.notes, m.host_id, u.full_name AS host_name,
            m.created_by, m.created_at, m.updated_at
     FROM meetings m
     LEFT JOIN projects p ON p.id = m.project_id
     LEFT JOIN leads l ON l.id = m.lead_id
     LEFT JOIN customers c ON c.id = m.customer_id
     LEFT JOIN users u ON u.id = m.host_id
     WHERE m.id = ? AND ${scope.sql}
     LIMIT 1`,
    [id, ...scope.params],
  );
  return rows[0] ?? null;
}

export async function insertMeeting(data: {
  projectId: number;
  title: string;
  leadId: number | null;
  customerId: number | null;
  scheduledAt: string;
  durationMins: number;
  mode: string;
  locationOrLink: string | null;
  notes: string | null;
  hostId: number;
  createdBy: number;
}): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO meetings (project_id, title, lead_id, customer_id, scheduled_at, duration_mins, mode, location_or_link, status, notes, host_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?)`,
    [
      data.projectId,
      data.title,
      data.leadId,
      data.customerId,
      data.scheduledAt,
      data.durationMins,
      data.mode,
      data.locationOrLink,
      data.notes,
      data.hostId,
      data.createdBy,
    ],
  );
  return Number(res.insertId);
}

export async function updateMeetingFields(
  id: number,
  data: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await pool.query(`UPDATE meetings SET ${setSql} WHERE id = ?`, [
    ...values,
    id,
  ]);
}

export async function deleteMeetingById(id: number): Promise<void> {
  await pool.query('DELETE FROM meetings WHERE id = ?', [id]);
}
