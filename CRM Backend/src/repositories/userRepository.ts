import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { DataScope } from '../types/auth.js';

type DbExecutor = PoolConnection | typeof pool;

export interface UserListRow extends RowDataPacket {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role_id: number;
  role_slug: string;
  role_name: string;
  manager_id: number | null;
  manager_name: string | null;
  data_scope: DataScope;
  is_active: number;
  token_version: number;
  last_login_at: Date | string | null;
  created_at: Date | string;
  override_count: number;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface RoleSlugRow extends RowDataPacket {
  id: number;
  slug: string;
  name: string;
}

export interface ListUsersFilters {
  search?: string;
  roleId?: number;
  isActive?: boolean;
  page: number;
  limit: number;
}

export async function listUsers(filters: ListUsersFilters): Promise<{
  rows: UserListRow[];
  total: number;
}> {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    const like = `%${filters.search}%`;
    clauses.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    params.push(like, like, like);
  }

  if (filters.roleId !== undefined) {
    clauses.push('u.role_id = ?');
    params.push(filters.roleId);
  }

  if (filters.isActive !== undefined) {
    clauses.push('u.is_active = ?');
    params.push(filters.isActive ? 1 : 0);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt FROM users u ${whereSql}`,
    params,
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const [rows] = await pool.query<UserListRow[]>(
    `SELECT u.id, u.full_name, u.email, u.phone,
            u.role_id, r.slug AS role_slug, r.name AS role_name,
            u.manager_id, m.full_name AS manager_name,
            u.data_scope, u.is_active, u.token_version,
            u.last_login_at, u.created_at,
            (SELECT COUNT(*) FROM user_permissions up WHERE up.user_id = u.id) AS override_count
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN users m ON m.id = u.manager_id
     ${whereSql}
     ORDER BY u.id ASC
     LIMIT ? OFFSET ?`,
    [...params, filters.limit, offset],
  );

  return { rows, total };
}

export async function findRoleById(
  roleId: number,
  executor: DbExecutor = pool,
): Promise<RoleSlugRow | null> {
  const [rows] = await executor.query<RoleSlugRow[]>(
    'SELECT id, slug, name FROM roles WHERE id = ? LIMIT 1',
    [roleId],
  );
  return rows[0] ?? null;
}

export async function countActiveSuperAdmins(
  executor: DbExecutor = pool,
): Promise<number> {
  const [rows] = await executor.query<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE r.slug = 'super_admin' AND u.is_active = 1`,
  );
  return Number(rows[0]?.cnt ?? 0);
}

export async function insertUser(
  data: {
    fullName: string;
    email: string;
    phone: string | null;
    passwordHash: string;
    roleId: number;
    managerId: number | null;
    dataScope: DataScope;
    isActive: boolean;
    createdBy: number;
  },
  connection: PoolConnection,
): Promise<number> {
  const [result] = await connection.query<ResultSetHeader>(
    `INSERT INTO users (full_name, email, phone, password_hash, role_id, manager_id, data_scope, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.fullName,
      data.email.trim().toLowerCase(),
      data.phone,
      data.passwordHash,
      data.roleId,
      data.managerId,
      data.dataScope,
      data.isActive ? 1 : 0,
      data.createdBy,
    ],
  );
  return Number(result.insertId);
}

export async function updateUserProfile(
  userId: number,
  data: {
    fullName?: string;
    phone?: string | null;
    roleId?: number;
    managerId?: number | null;
    dataScope?: DataScope;
    bumpTokenVersion?: boolean;
  },
  connection: PoolConnection,
): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (data.fullName !== undefined) {
    sets.push('full_name = ?');
    params.push(data.fullName);
  }
  if (data.phone !== undefined) {
    sets.push('phone = ?');
    params.push(data.phone);
  }
  if (data.roleId !== undefined) {
    sets.push('role_id = ?');
    params.push(data.roleId);
  }
  if (data.managerId !== undefined) {
    sets.push('manager_id = ?');
    params.push(data.managerId);
  }
  if (data.dataScope !== undefined) {
    sets.push('data_scope = ?');
    params.push(data.dataScope);
  }
  if (data.bumpTokenVersion) {
    sets.push('token_version = token_version + 1');
  }

  if (sets.length === 0) return;

  params.push(userId);
  await connection.query(
    `UPDATE users SET ${sets.join(', ')} WHERE id = ?`,
    params,
  );
}

export async function setUserActiveStatus(
  userId: number,
  isActive: boolean,
  connection: PoolConnection,
): Promise<void> {
  await connection.query(
    `UPDATE users
     SET is_active = ?, token_version = token_version + 1
     WHERE id = ?`,
    [isActive ? 1 : 0, userId],
  );
}

export async function replaceUserPermissionOverrides(
  userId: number,
  overrides: Array<{ permissionId: number; isAllowed: boolean }>,
  updatedBy: number,
  connection: PoolConnection,
): Promise<void> {
  await connection.query('DELETE FROM user_permissions WHERE user_id = ?', [
    userId,
  ]);

  if (overrides.length === 0) return;

  for (const ov of overrides) {
    await connection.query(
      `INSERT INTO user_permissions (user_id, permission_id, is_allowed, updated_by)
       VALUES (?, ?, ?, ?)`,
      [userId, ov.permissionId, ov.isAllowed ? 1 : 0, updatedBy],
    );
  }
}

export async function bumpUserTokenVersion(
  userId: number,
  connection: PoolConnection,
): Promise<void> {
  await connection.query(
    'UPDATE users SET token_version = token_version + 1 WHERE id = ?',
    [userId],
  );
}
