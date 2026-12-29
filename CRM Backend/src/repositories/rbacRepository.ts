import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import type { DataScope, SidebarModuleDTO } from '../types/auth.js';

type DbExecutor = PoolConnection | typeof pool;

export interface UserWithRoleRow extends RowDataPacket {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  role_id: number;
  role_slug: string;
  role_name: string;
  manager_id: number | null;
  data_scope: DataScope;
  is_active: number;
  token_version: number;
  last_login_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface PermissionCodeRow extends RowDataPacket {
  id: number;
  code: string;
  module_key: string;
  action: string;
  description: string | null;
}

interface OverrideRow extends RowDataPacket {
  permission_id: number;
  code: string;
  is_allowed: number;
}

interface ModuleRow extends RowDataPacket {
  id: number;
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sort_order: number;
  is_active: number;
}

interface RoleRow extends RowDataPacket {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  is_system: number;
}

interface RolePermCodeRow extends RowDataPacket {
  role_id: number;
  code: string;
}

interface TeamMemberRow extends RowDataPacket {
  id: number;
}

export interface RoleTemplateDTO {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  defaultPermissions: string[];
}

export interface PermissionCatalogModuleDTO {
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sortOrder: number;
  actions: Array<{
    id: number;
    action: string;
    code: string;
    description: string | null;
  }>;
}

export async function findUserWithRoleById(
  userId: number,
  executor: DbExecutor = pool,
): Promise<UserWithRoleRow | null> {
  const [rows] = await executor.query<UserWithRoleRow[]>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.password_hash,
            u.role_id, r.slug AS role_slug, r.name AS role_name,
            u.manager_id, u.data_scope, u.is_active, u.token_version,
            u.last_login_at, u.created_at, u.updated_at
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.id = ?
     LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function findUserWithRoleByEmail(
  email: string,
  executor: DbExecutor = pool,
): Promise<UserWithRoleRow | null> {
  const [rows] = await executor.query<UserWithRoleRow[]>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.password_hash,
            u.role_id, r.slug AS role_slug, r.name AS role_name,
            u.manager_id, u.data_scope, u.is_active, u.token_version,
            u.last_login_at, u.created_at, u.updated_at
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.email = ?
     LIMIT 1`,
    [email.trim().toLowerCase()],
  );
  return rows[0] ?? null;
}

export async function getAllPermissions(
  executor: DbExecutor = pool,
): Promise<PermissionCodeRow[]> {
  const [rows] = await executor.query<PermissionCodeRow[]>(
    `SELECT id, code, module_key, action, description
     FROM permissions
     ORDER BY module_key ASC, id ASC`,
  );
  return rows;
}

export async function getRolePermissionCodes(
  roleId: number,
  executor: DbExecutor = pool,
): Promise<string[]> {
  const [rows] = await executor.query<PermissionCodeRow[]>(
    `SELECT p.id, p.code, p.module_key, p.action, p.description
     FROM role_permissions rp
     INNER JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?
     ORDER BY p.code ASC`,
    [roleId],
  );
  return rows.map((r) => r.code);
}

export async function getUserPermissionOverrides(
  userId: number,
  executor: DbExecutor = pool,
): Promise<Array<{ permissionId: number; code: string; isAllowed: boolean }>> {
  const [rows] = await executor.query<OverrideRow[]>(
    `SELECT up.permission_id, p.code, up.is_allowed
     FROM user_permissions up
     INNER JOIN permissions p ON p.id = up.permission_id
     WHERE up.user_id = ?
     ORDER BY p.code ASC`,
    [userId],
  );
  return rows.map((r) => ({
    permissionId: Number(r.permission_id),
    code: r.code,
    isAllowed: Number(r.is_allowed) === 1,
  }));
}

export async function getEffectivePermissionsForUser(
  userId: number,
  roleId: number,
  roleSlug: string,
  executor: DbExecutor = pool,
): Promise<string[]> {
  if (roleSlug === 'super_admin') {
    const all = await getAllPermissions(executor);
    return all.map((p) => p.code).sort();
  }

  const [roleCodes, overrides] = await Promise.all([
    getRolePermissionCodes(roleId, executor),
    getUserPermissionOverrides(userId, executor),
  ]);

  const effective = new Set<string>(roleCodes);
  for (const ov of overrides) {
    if (ov.isAllowed) {
      effective.add(ov.code);
    } else {
      effective.delete(ov.code);
    }
  }

  return Array.from(effective).sort();
}

export async function getSidebarModulesForPermissions(
  permissions: string[],
  isSuperAdmin: boolean,
  executor: DbExecutor = pool,
): Promise<SidebarModuleDTO[]> {
  const [rows] = await executor.query<ModuleRow[]>(
    `SELECT id, \`key\`, label, route, icon, section, sort_order, is_active
     FROM modules
     WHERE is_active = 1
     ORDER BY sort_order ASC, id ASC`,
  );

  const permSet = new Set(permissions);
  return rows
    .filter((mod) => isSuperAdmin || permSet.has(`${mod.key}.view`))
    .map((mod) => ({
      key: mod.key,
      label: mod.label,
      route: mod.route,
      icon: mod.icon,
      section: mod.section,
      sortOrder: Number(mod.sort_order),
    }));
}

export async function getTeamUserIds(
  managerId: number,
  executor: DbExecutor = pool,
): Promise<number[]> {
  const [rows] = await executor.query<TeamMemberRow[]>(
    `SELECT id FROM users WHERE manager_id = ?`,
    [managerId],
  );
  return Array.from(new Set([managerId, ...rows.map((r) => Number(r.id))]));
}

export async function getRolesWithTemplates(): Promise<RoleTemplateDTO[]> {
  const [roles] = await pool.query<RoleRow[]>(
    `SELECT id, slug, name, description, is_system
     FROM roles
     ORDER BY id ASC`,
  );

  const [rolePerms] = await pool.query<RolePermCodeRow[]>(
    `SELECT rp.role_id, p.code
     FROM role_permissions rp
     INNER JOIN permissions p ON p.id = rp.permission_id
     ORDER BY p.code ASC`,
  );

  const allPerms = await getAllPermissions();
  const allCodes = allPerms.map((p) => p.code).sort();

  const grouped = new Map<number, string[]>();
  for (const rp of rolePerms) {
    const rid = Number(rp.role_id);
    const list = grouped.get(rid) ?? [];
    list.push(rp.code);
    grouped.set(rid, list);
  }

  return roles.map((r) => ({
    id: Number(r.id),
    slug: r.slug,
    name: r.name,
    description: r.description,
    isSystem: Number(r.is_system) === 1,
    defaultPermissions:
      r.slug === 'super_admin' ? allCodes : (grouped.get(Number(r.id)) ?? []),
  }));
}

export async function getPermissionCatalog(): Promise<PermissionCatalogModuleDTO[]> {
  const [modules] = await pool.query<ModuleRow[]>(
    `SELECT id, \`key\`, label, route, icon, section, sort_order, is_active
     FROM modules
     WHERE is_active = 1
     ORDER BY sort_order ASC, id ASC`,
  );

  const perms = await getAllPermissions();
  const actionOrder = ['view', 'create', 'edit', 'delete', 'assign', 'convert', 'export'];

  const byModule = new Map<string, PermissionCatalogModuleDTO['actions']>();
  for (const p of perms) {
    const list = byModule.get(p.module_key) ?? [];
    list.push({
      id: Number(p.id),
      action: p.action,
      code: p.code,
      description: p.description,
    });
    byModule.set(p.module_key, list);
  }

  return modules.map((mod) => {
    const actions = (byModule.get(mod.key) ?? []).sort((a, b) => {
      const ia = actionOrder.indexOf(a.action);
      const ib = actionOrder.indexOf(b.action);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return {
      key: mod.key,
      label: mod.label,
      route: mod.route,
      icon: mod.icon,
      section: mod.section,
      sortOrder: Number(mod.sort_order),
      actions,
    };
  });
}
