import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { AssignedProjectDTO, DataScope } from '../types/auth.js';
import {
  getAllPermissions,
  getRolePermissionCodes,
  getSidebarModulesForPermissions,
} from './rbacRepository.js';

type DbExecutor = PoolConnection | typeof pool;

export interface ProjectRow extends RowDataPacket {
  id: number;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  status: string;
  version: string | null;
  base_price: string | number;
  color: string;
  created_by: number | null;
  created_at: Date | string;
  updated_at: Date | string;
  members_count?: number;
  leads_count?: number;
  open_bugs_count?: number;
  won_revenue?: string | number;
}

export interface ProjectMembershipRow extends RowDataPacket {
  project_id: number;
  project_code: string;
  project_name: string;
  project_slug: string;
  project_category: string;
  project_status: string;
  project_color: string;
  user_id: number;
  full_name?: string;
  email?: string;
  project_role_id: number;
  role_slug: string;
  role_name: string;
  project_data_scope: DataScope;
  is_active: number;
  assigned_at?: Date | string;
}

interface OverrideRow extends RowDataPacket {
  permission_id: number;
  code: string;
  is_allowed: number;
}

export async function getProjectUserOverrides(
  projectId: number,
  userId: number,
  executor: DbExecutor = pool,
): Promise<Array<{ permissionId: number; code: string; isAllowed: boolean }>> {
  const [rows] = await executor.query<OverrideRow[]>(
    `SELECT pup.permission_id, p.code, pup.is_allowed
     FROM project_user_permissions pup
     INNER JOIN permissions p ON p.id = pup.permission_id
     WHERE pup.project_id = ? AND pup.user_id = ?
     ORDER BY p.code ASC`,
    [projectId, userId],
  );
  return rows.map((r) => ({
    permissionId: Number(r.permission_id),
    code: r.code,
    isAllowed: Number(r.is_allowed) === 1,
  }));
}

export async function getEffectivePermissionsForProjectUser(
  projectId: number,
  userId: number,
  projectRoleId: number,
  projectRoleSlug: string,
  executor: DbExecutor = pool,
): Promise<string[]> {
  if (projectRoleSlug === 'super_admin') {
    const all = await getAllPermissions(executor);
    return all.map((p) => p.code).sort();
  }

  const [roleCodes, overrides] = await Promise.all([
    getRolePermissionCodes(projectRoleId, executor),
    getProjectUserOverrides(projectId, userId, executor),
  ]);

  const effective = new Set<string>(roleCodes);
  for (const ov of overrides) {
    if (ov.isAllowed) effective.add(ov.code);
    else effective.delete(ov.code);
  }
  return Array.from(effective).sort();
}

export async function getAssignedProjectsForUser(
  userId: number,
  isSuperAdmin: boolean,
): Promise<AssignedProjectDTO[]> {
  if (isSuperAdmin) {
    const [projects] = await pool.query<ProjectRow[]>(
      `SELECT id, code, name, slug, category, status, color
       FROM projects
       WHERE deleted_at IS NULL
       ORDER BY name ASC`,
    );
    const allPerms = await getAllPermissions();
    const allCodes = allPerms.map((p) => p.code).sort();
    const allSidebar = await getSidebarModulesForPermissions(allCodes, true);

    return projects.map((p) => ({
      id: Number(p.id),
      code: p.code,
      name: p.name,
      slug: p.slug,
      category: p.category,
      status: p.status,
      color: p.color,
      roleId: 1,
      roleSlug: 'super_admin',
      roleName: 'Super Admin',
      dataScope: 'all',
      permissions: allCodes,
      sidebarModules: allSidebar,
    }));
  }

  const [rows] = await pool.query<ProjectMembershipRow[]>(
    `SELECT
       pu.project_id, p.code AS project_code, p.name AS project_name,
       p.slug AS project_slug, p.category AS project_category,
       p.status AS project_status, p.color AS project_color,
       pu.user_id, pu.project_role_id, r.slug AS role_slug, r.name AS role_name,
       pu.project_data_scope, pu.is_active
     FROM project_users pu
     INNER JOIN projects p ON p.id = pu.project_id
     INNER JOIN roles r ON r.id = pu.project_role_id
     WHERE pu.user_id = ? AND pu.is_active = 1 AND p.deleted_at IS NULL
     ORDER BY p.name ASC`,
    [userId],
  );

  const results: AssignedProjectDTO[] = [];
  for (const row of rows) {
    const pid = Number(row.project_id);
    const roleId = Number(row.project_role_id);
    const permissions = await getEffectivePermissionsForProjectUser(
      pid,
      userId,
      roleId,
      row.role_slug,
    );
    const sidebarModules = await getSidebarModulesForPermissions(
      permissions,
      row.role_slug === 'super_admin',
    );
    results.push({
      id: pid,
      code: row.project_code,
      name: row.project_name,
      slug: row.project_slug,
      category: row.project_category,
      status: row.project_status,
      color: row.project_color,
      roleId,
      roleSlug: row.role_slug,
      roleName: row.role_name,
      dataScope: row.role_slug === 'super_admin' ? 'all' : row.project_data_scope,
      permissions,
      sidebarModules,
    });
  }
  return results;
}

export async function findProjectById(
  projectId: number,
  executor: DbExecutor = pool,
): Promise<ProjectRow | null> {
  const [rows] = await executor.query<ProjectRow[]>(
    `SELECT id, code, name, slug, description, category, status, version,
            base_price, color, created_by, created_at, updated_at
     FROM projects
     WHERE id = ? AND deleted_at IS NULL
     LIMIT 1`,
    [projectId],
  );
  return rows[0] ?? null;
}

export async function findProjectMembership(
  projectId: number,
  userId: number,
  executor: DbExecutor = pool,
): Promise<ProjectMembershipRow | null> {
  const [rows] = await executor.query<ProjectMembershipRow[]>(
    `SELECT
       pu.project_id, p.code AS project_code, p.name AS project_name,
       p.slug AS project_slug, p.category AS project_category,
       p.status AS project_status, p.color AS project_color,
       pu.user_id, pu.project_role_id, r.slug AS role_slug, r.name AS role_name,
       pu.project_data_scope, pu.is_active, pu.assigned_at
     FROM project_users pu
     INNER JOIN projects p ON p.id = pu.project_id
     INNER JOIN roles r ON r.id = pu.project_role_id
     WHERE pu.project_id = ? AND pu.user_id = ? AND p.deleted_at IS NULL
     LIMIT 1`,
    [projectId, userId],
  );
  return rows[0] ?? null;
}

export async function listProjectsWithMetrics(params: {
  search?: string;
  status?: string;
  category?: string;
  allowedProjectIds: number[] | null;
}): Promise<ProjectRow[]> {
  const clauses: string[] = ['p.deleted_at IS NULL'];
  const values: unknown[] = [];

  if (params.allowedProjectIds !== null) {
    if (params.allowedProjectIds.length === 0) return [];
    const ph = params.allowedProjectIds.map(() => '?').join(', ');
    clauses.push(`p.id IN (${ph})`);
    values.push(...params.allowedProjectIds);
  }

  if (params.search) {
    const like = `%${params.search}%`;
    clauses.push('(p.name LIKE ? OR p.code LIKE ? OR p.description LIKE ?)');
    values.push(like, like, like);
  }
  if (params.status) {
    clauses.push('p.status = ?');
    values.push(params.status);
  }
  if (params.category) {
    clauses.push('p.category = ?');
    values.push(params.category);
  }

  const [rows] = await pool.query<ProjectRow[]>(
    `SELECT
       p.id, p.code, p.name, p.slug, p.description, p.category, p.status,
       p.version, p.base_price, p.color, p.created_by, p.created_at, p.updated_at,
       COALESCE(pu_agg.members_count, 0) AS members_count,
       COALESCE(l_agg.leads_count, 0) AS leads_count,
       COALESCE(b_agg.open_bugs_count, 0) AS open_bugs_count,
       COALESCE(d_agg.won_revenue, 0) AS won_revenue
     FROM projects p
     LEFT JOIN (
       SELECT project_id, COUNT(*) AS members_count
       FROM project_users
       WHERE is_active = 1
       GROUP BY project_id
     ) pu_agg ON pu_agg.project_id = p.id
     LEFT JOIN (
       SELECT project_id, COUNT(*) AS leads_count
       FROM leads
       WHERE deleted_at IS NULL AND project_id IS NOT NULL
       GROUP BY project_id
     ) l_agg ON l_agg.project_id = p.id
     LEFT JOIN (
       SELECT project_id, COUNT(*) AS open_bugs_count
       FROM bugs
       WHERE deleted_at IS NULL AND status IN ('open', 'in_progress', 'in_review', 'reopened')
       GROUP BY project_id
     ) b_agg ON b_agg.project_id = p.id
     LEFT JOIN (
       SELECT project_id, COALESCE(SUM(value), 0) AS won_revenue
       FROM deals
       WHERE stage = 'closed_won' AND project_id IS NOT NULL
       GROUP BY project_id
     ) d_agg ON d_agg.project_id = p.id
     WHERE ${clauses.join(' AND ')}
     ORDER BY p.name ASC`,
    values,
  );
  return rows;
}

export async function insertProject(
  data: {
    code: string;
    name: string;
    slug: string;
    description: string | null;
    category: string;
    status: string;
    version: string | null;
    basePrice: number;
    color: string;
    createdBy: number;
  },
  executor: DbExecutor = pool,
): Promise<number> {
  const [res] = await executor.query<ResultSetHeader>(
    `INSERT INTO projects (code, name, slug, description, category, status, version, base_price, color, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.code.toUpperCase(),
      data.name,
      data.slug,
      data.description,
      data.category,
      data.status,
      data.version,
      data.basePrice,
      data.color,
      data.createdBy,
    ],
  );
  return Number(res.insertId);
}

export async function updateProjectFields(
  projectId: number,
  data: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const setSql = entries.map(([col]) => `${col} = ?`).join(', ');
  const values = entries.map(([, v]) => v);
  await pool.query(`UPDATE projects SET ${setSql} WHERE id = ?`, [
    ...values,
    projectId,
  ]);
}

export async function softDeleteProject(projectId: number): Promise<void> {
  await pool.query(
    "UPDATE projects SET deleted_at = UTC_TIMESTAMP(), status = 'archived' WHERE id = ?",
    [projectId],
  );
}

export async function listProjectMembers(projectId: number) {
  const [rows] = await pool.query<ProjectMembershipRow[]>(
    `SELECT
       pu.project_id, p.code AS project_code, p.name AS project_name,
       p.slug AS project_slug, p.category AS project_category,
       p.status AS project_status, p.color AS project_color,
       pu.user_id, u.full_name, u.email,
       pu.project_role_id, r.slug AS role_slug, r.name AS role_name,
       pu.project_data_scope, pu.is_active, pu.assigned_at
     FROM project_users pu
     INNER JOIN projects p ON p.id = pu.project_id
     INNER JOIN users u ON u.id = pu.user_id
     INNER JOIN roles r ON r.id = pu.project_role_id
     WHERE pu.project_id = ?
     ORDER BY u.full_name ASC`,
    [projectId],
  );

  const members = [];
  for (const row of rows) {
    const uid = Number(row.user_id);
    const rid = Number(row.project_role_id);
    const [overrides, effectivePermissions, roleDefaults] = await Promise.all([
      getProjectUserOverrides(projectId, uid),
      getEffectivePermissionsForProjectUser(projectId, uid, rid, row.role_slug),
      getRolePermissionCodes(rid),
    ]);
    members.push({
      projectId,
      userId: uid,
      fullName: row.full_name ?? '',
      email: row.email ?? '',
      projectRoleId: rid,
      roleSlug: row.role_slug,
      roleName: row.role_name,
      projectDataScope: row.project_data_scope,
      isActive: Number(row.is_active) === 1,
      assignedAt:
        row.assigned_at instanceof Date
          ? row.assigned_at.toISOString()
          : String(row.assigned_at ?? ''),
      overrideCount: overrides.length,
      roleDefaultPermissions: roleDefaults,
      effectivePermissions,
    });
  }
  return members;
}

export async function listProjectMemberOptions(projectId: number) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT u.id, u.full_name, r.name AS role_name, r.slug AS role_slug
     FROM project_users pu
     INNER JOIN users u ON u.id = pu.user_id
     INNER JOIN roles r ON r.id = pu.project_role_id
     WHERE pu.project_id = ? AND pu.is_active = 1 AND u.is_active = 1
     ORDER BY u.full_name ASC`,
    [projectId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name),
    roleName: String(r.role_name),
    roleSlug: String(r.role_slug),
  }));
}

export async function upsertProjectMember(
  data: {
    projectId: number;
    userId: number;
    projectRoleId: number;
    projectDataScope: DataScope;
    isActive: boolean;
    assignedBy: number;
  },
  conn: PoolConnection,
): Promise<void> {
  await conn.query(
    `INSERT INTO project_users (project_id, user_id, project_role_id, project_data_scope, is_active, assigned_by)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       project_role_id = VALUES(project_role_id),
       project_data_scope = VALUES(project_data_scope),
       is_active = VALUES(is_active),
       assigned_by = VALUES(assigned_by)`,
    [
      data.projectId,
      data.userId,
      data.projectRoleId,
      data.projectDataScope,
      data.isActive ? 1 : 0,
      data.assignedBy,
    ],
  );
}

export async function replaceProjectUserOverrides(
  projectId: number,
  userId: number,
  overrides: Array<{ permissionId: number; isAllowed: boolean }>,
  updatedBy: number,
  conn: PoolConnection,
): Promise<void> {
  await conn.query(
    'DELETE FROM project_user_permissions WHERE project_id = ? AND user_id = ?',
    [projectId, userId],
  );
  for (const ov of overrides) {
    await conn.query(
      `INSERT INTO project_user_permissions (project_id, user_id, permission_id, is_allowed, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [projectId, userId, ov.permissionId, ov.isAllowed ? 1 : 0, updatedBy],
    );
  }
}

export async function removeProjectMember(
  projectId: number,
  userId: number,
  conn: PoolConnection,
): Promise<void> {
  await conn.query(
    'DELETE FROM project_user_permissions WHERE project_id = ? AND user_id = ?',
    [projectId, userId],
  );
  await conn.query(
    'DELETE FROM project_users WHERE project_id = ? AND user_id = ?',
    [projectId, userId],
  );
}
