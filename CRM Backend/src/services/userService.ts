import { pool } from '../config/database.js';
import {
  revokeAllUserRefreshTokens,
  updateUserPasswordAndBumpVersion,
} from '../repositories/authRepository.js';
import {
  findUserWithRoleByEmail,
  findUserWithRoleById,
  getAllPermissions,
  getEffectivePermissionsForUser,
  getRolePermissionCodes,
  getSidebarModulesForPermissions,
  getUserPermissionOverrides,
} from '../repositories/rbacRepository.js';
import {
  bumpUserTokenVersion,
  countActiveSuperAdmins,
  findRoleById,
  insertUser,
  listUsers,
  replaceUserPermissionOverrides,
  setUserActiveStatus,
  updateUserProfile,
  type ListUsersFilters,
} from '../repositories/userRepository.js';
import {
  emitPermissionsUpdated,
  emitUserDeactivated,
} from '../sockets/notificationSocket.js';
import type { DataScope } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import { hashPassword } from '../utils/password.js';
import { sendWelcomeEmail } from './emailService.js';

function toIsoOrNull(val: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return new Date(val).toISOString();
}

/**
 * Ensures valid permission codes and enforces auto-dependency:
 * granting any non-`view` action on a module automatically grants `<module>.view`.
 */
async function normalizePermissionCodes(
  requestedCodes: string[],
): Promise<{
  effectiveSet: Set<string>;
  permIdByCode: Map<string, number>;
}> {
  const allPerms = await getAllPermissions();
  const permIdByCode = new Map<string, number>(
    allPerms.map((p) => [p.code, Number(p.id)]),
  );

  const unknown = requestedCodes.filter((code) => !permIdByCode.has(code));
  if (unknown.length > 0) {
    throw new AppError(
      `Unknown permission code(s): ${unknown.join(', ')}`,
      400,
      'UNKNOWN_PERMISSIONS',
    );
  }

  const effectiveSet = new Set<string>(requestedCodes);
  for (const code of Array.from(effectiveSet)) {
    const [moduleKey, action] = code.split('.');
    if (moduleKey && action && action !== 'view') {
      const viewCode = `${moduleKey}.view`;
      if (permIdByCode.has(viewCode)) {
        effectiveSet.add(viewCode);
      }
    }
  }

  return { effectiveSet, permIdByCode };
}

function computeOverridesFromDesired(
  desiredSet: Set<string>,
  roleDefaultCodes: string[],
  permIdByCode: Map<string, number>,
): Array<{ permissionId: number; isAllowed: boolean }> {
  const defaultSet = new Set(roleDefaultCodes);
  const overrides: Array<{ permissionId: number; isAllowed: boolean }> = [];

  for (const [code, permId] of permIdByCode.entries()) {
    const inDefault = defaultSet.has(code);
    const inDesired = desiredSet.has(code);
    if (inDesired && !inDefault) {
      overrides.push({ permissionId: permId, isAllowed: true });
    } else if (!inDesired && inDefault) {
      overrides.push({ permissionId: permId, isAllowed: false });
    }
  }

  return overrides;
}

export async function getUsers(filters: ListUsersFilters) {
  const { rows, total } = await listUsers(filters);
  return {
    items: rows.map((u) => ({
      id: Number(u.id),
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      roleId: Number(u.role_id),
      roleSlug: u.role_slug,
      roleName: u.role_name,
      managerId: u.manager_id !== null ? Number(u.manager_id) : null,
      managerName: u.manager_name,
      dataScope: u.role_slug === 'super_admin' ? 'all' : u.data_scope,
      isActive: Number(u.is_active) === 1,
      tokenVersion: Number(u.token_version),
      overrideCount: Number(u.override_count),
      lastLoginAt: toIsoOrNull(u.last_login_at),
      createdAt: toIsoOrNull(u.created_at),
    })),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

export async function getUserDetail(userId: number) {
  const userRow = await findUserWithRoleById(userId);
  if (!userRow) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const roleId = Number(userRow.role_id);
  const isSuperAdmin = userRow.role_slug === 'super_admin';

  const [roleDefaults, overrides, effectivePermissions] = await Promise.all([
    isSuperAdmin
      ? getAllPermissions().then((all) => all.map((p) => p.code).sort())
      : getRolePermissionCodes(roleId),
    getUserPermissionOverrides(userId),
    getEffectivePermissionsForUser(userId, roleId, userRow.role_slug),
  ]);

  const sidebarModules = await getSidebarModulesForPermissions(
    effectivePermissions,
    isSuperAdmin,
  );

  return {
    id: Number(userRow.id),
    fullName: userRow.full_name,
    email: userRow.email,
    phone: userRow.phone,
    roleId,
    roleSlug: userRow.role_slug,
    roleName: userRow.role_name,
    managerId: userRow.manager_id !== null ? Number(userRow.manager_id) : null,
    dataScope: isSuperAdmin ? 'all' : userRow.data_scope,
    isActive: Number(userRow.is_active) === 1,
    isSuperAdmin,
    lastLoginAt: toIsoOrNull(userRow.last_login_at),
    createdAt: toIsoOrNull(userRow.created_at),
    roleDefaultPermissions: roleDefaults,
    overrides: overrides.map((o) => ({
      code: o.code,
      isAllowed: o.isAllowed,
    })),
    effectivePermissions,
    sidebarModules,
  };
}

export async function createUser(
  actorId: number,
  input: {
    fullName: string;
    email: string;
    phone?: string | null;
    password: string;
    roleId: number;
    managerId?: number | null;
    dataScope: DataScope;
    isActive: boolean;
    permissions?: string[];
  },
) {
  const existing = await findUserWithRoleByEmail(input.email);
  if (existing) {
    throw new AppError('A user with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const role = await findRoleById(input.roleId);
  if (!role) {
    throw new AppError('Selected role does not exist', 400, 'INVALID_ROLE');
  }

  if (input.managerId) {
    const manager = await findUserWithRoleById(input.managerId);
    if (!manager) {
      throw new AppError('Selected manager does not exist', 400, 'INVALID_MANAGER');
    }
  }

  const passwordHash = await hashPassword(input.password);
  const effectiveScope: DataScope =
    role.slug === 'super_admin' ? 'all' : input.dataScope;

  let computedOverrides: Array<{ permissionId: number; isAllowed: boolean }> = [];
  let effectiveForAudit: string[] = [];

  if (role.slug !== 'super_admin') {
    // Safer-by-default: new non-Super-Admin accounts start with 0 global permissions
    // until granted per-project access inside Projects → Access.
    const requestedCodes = input.permissions ?? [];
    const { effectiveSet, permIdByCode } = await normalizePermissionCodes(
      requestedCodes,
    );
    const roleDefaults = await getRolePermissionCodes(role.id);
    computedOverrides = computeOverridesFromDesired(
      effectiveSet,
      roleDefaults,
      permIdByCode,
    );
    effectiveForAudit = Array.from(effectiveSet).sort();
  }

  const conn = await pool.getConnection();
  let newUserId: number;

  try {
    await conn.beginTransaction();

    newUserId = await insertUser(
      {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        roleId: role.id,
        managerId: input.managerId ?? null,
        dataScope: effectiveScope,
        isActive: input.isActive,
        createdBy: actorId,
      },
      conn,
    );

    if (computedOverrides.length > 0) {
      await replaceUserPermissionOverrides(
        newUserId,
        computedOverrides,
        actorId,
        conn,
      );
    }

    await writeAuditLog(
      {
        actorId,
        entityType: 'user',
        entityId: newUserId,
        action: 'create_user',
        newValue: {
          email: input.email.toLowerCase(),
          roleSlug: role.slug,
          dataScope: effectiveScope,
          isActive: input.isActive,
          overrideCount: computedOverrides.length,
          ...(effectiveForAudit.length > 0 ? { permissions: effectiveForAudit } : {}),
        },
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // Non-blocking welcome email (logs preview when SMTP is not configured).
  void sendWelcomeEmail({
    to: input.email.toLowerCase(),
    fullName: input.fullName,
    roleName: role.name,
  }).catch((err) => {
    console.error('[Email] Welcome email failed:', err);
  });

  return getUserDetail(newUserId);
}

export async function updateUser(
  actorId: number,
  userId: number,
  input: {
    fullName?: string;
    phone?: string | null;
    roleId?: number;
    managerId?: number | null;
    dataScope?: DataScope;
  },
) {
  const existing = await findUserWithRoleById(userId);
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (input.managerId === userId) {
    throw new AppError('A user cannot be their own manager', 400, 'INVALID_MANAGER');
  }

  if (input.managerId) {
    const manager = await findUserWithRoleById(input.managerId);
    if (!manager) {
      throw new AppError('Selected manager does not exist', 400, 'INVALID_MANAGER');
    }
  }

  let targetRoleSlug = existing.role_slug;
  let roleChanged = false;

  if (input.roleId !== undefined && input.roleId !== Number(existing.role_id)) {
    const nextRole = await findRoleById(input.roleId);
    if (!nextRole) {
      throw new AppError('Selected role does not exist', 400, 'INVALID_ROLE');
    }

    if (
      existing.role_slug === 'super_admin' &&
      nextRole.slug !== 'super_admin' &&
      Number(existing.is_active) === 1
    ) {
      const superCount = await countActiveSuperAdmins();
      if (superCount <= 1) {
        throw new AppError(
          'Cannot demote the last active Super Admin',
          400,
          'LAST_SUPER_ADMIN',
        );
      }
    }

    targetRoleSlug = nextRole.slug;
    roleChanged = true;
  }

  const nextScope =
    targetRoleSlug === 'super_admin' ? 'all' : input.dataScope;
  const scopeChanged =
    nextScope !== undefined && nextScope !== existing.data_scope;

  const oldEffective =
    roleChanged && targetRoleSlug !== 'super_admin'
      ? await getEffectivePermissionsForUser(
          userId,
          Number(existing.role_id),
          existing.role_slug,
        )
      : null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await updateUserProfile(
      userId,
      {
        fullName: input.fullName,
        phone: input.phone,
        roleId: input.roleId,
        managerId: input.managerId,
        dataScope: nextScope,
        bumpTokenVersion: roleChanged || scopeChanged,
      },
      conn,
    );

    if (roleChanged && targetRoleSlug === 'super_admin') {
      await replaceUserPermissionOverrides(userId, [], actorId, conn);
    } else if (
      roleChanged &&
      input.roleId !== undefined &&
      targetRoleSlug !== 'super_admin' &&
      oldEffective !== null &&
      oldEffective.length === 0
    ) {
      // Keep zero-permission accounts locked down when changing default role label.
      const { permIdByCode } = await normalizePermissionCodes([]);
      const nextDefaults = await getRolePermissionCodes(input.roleId, conn);
      const denyOverrides = computeOverridesFromDesired(
        new Set(),
        nextDefaults,
        permIdByCode,
      );
      await replaceUserPermissionOverrides(userId, denyOverrides, actorId, conn);
    }

    await writeAuditLog(
      {
        actorId,
        entityType: 'user',
        entityId: userId,
        action: 'update_user',
        oldValue: {
          fullName: existing.full_name,
          roleId: Number(existing.role_id),
          roleSlug: existing.role_slug,
          dataScope: existing.data_scope,
          managerId: existing.manager_id,
        },
        newValue: {
          fullName: input.fullName ?? existing.full_name,
          roleId: input.roleId ?? Number(existing.role_id),
          roleSlug: targetRoleSlug,
          dataScope: nextScope ?? existing.data_scope,
          managerId:
            input.managerId !== undefined ? input.managerId : existing.manager_id,
        },
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  if (roleChanged || scopeChanged) {
    emitPermissionsUpdated(userId);
  }

  return getUserDetail(userId);
}

export async function updateUserPermissions(
  actorId: number,
  userId: number,
  requestedPermissions: string[],
) {
  const existing = await findUserWithRoleById(userId);
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (existing.role_slug === 'super_admin') {
    throw new AppError(
      'Super Admin always has unrestricted access to all permissions.',
      400,
      'SUPER_ADMIN_IMMUTABLE_PERMS',
    );
  }

  const { effectiveSet, permIdByCode } = await normalizePermissionCodes(
    requestedPermissions,
  );
  const roleId = Number(existing.role_id);

  const [roleDefaults, oldEffective] = await Promise.all([
    getRolePermissionCodes(roleId),
    getEffectivePermissionsForUser(userId, roleId, existing.role_slug),
  ]);

  const overrides = computeOverridesFromDesired(
    effectiveSet,
    roleDefaults,
    permIdByCode,
  );
  const newEffective = Array.from(effectiveSet).sort();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await replaceUserPermissionOverrides(userId, overrides, actorId, conn);
    await bumpUserTokenVersion(userId, conn);

    await writeAuditLog(
      {
        actorId,
        entityType: 'user_permissions',
        entityId: userId,
        action: 'update_permissions',
        oldValue: { permissions: oldEffective },
        newValue: {
          permissions: newEffective,
          overrideCount: overrides.length,
        },
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // Push live update strictly after DB commit so the client fetches fresh permissions.
  emitPermissionsUpdated(userId);

  return getUserDetail(userId);
}

export async function resetUserPermissions(actorId: number, userId: number) {
  const existing = await findUserWithRoleById(userId);
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (existing.role_slug === 'super_admin') {
    return getUserDetail(userId);
  }

  const oldEffective = await getEffectivePermissionsForUser(
    userId,
    Number(existing.role_id),
    existing.role_slug,
  );

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await replaceUserPermissionOverrides(userId, [], actorId, conn);
    await bumpUserTokenVersion(userId, conn);

    const roleDefaults = await getRolePermissionCodes(
      Number(existing.role_id),
      conn,
    );

    await writeAuditLog(
      {
        actorId,
        entityType: 'user_permissions',
        entityId: userId,
        action: 'reset_permissions_to_role_default',
        oldValue: { permissions: oldEffective },
        newValue: { permissions: roleDefaults },
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitPermissionsUpdated(userId);
  return getUserDetail(userId);
}

export async function toggleUserStatus(
  actorId: number,
  userId: number,
  isActive: boolean,
) {
  const existing = await findUserWithRoleById(userId);
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (!isActive && actorId === userId) {
    throw new AppError(
      'You cannot deactivate your own account',
      400,
      'CANNOT_DEACTIVATE_SELF',
    );
  }

  if (
    !isActive &&
    existing.role_slug === 'super_admin' &&
    Number(existing.is_active) === 1
  ) {
    const superCount = await countActiveSuperAdmins();
    if (superCount <= 1) {
      throw new AppError(
        'Cannot deactivate the last active Super Admin',
        400,
        'LAST_SUPER_ADMIN',
      );
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await setUserActiveStatus(userId, isActive, conn);
    if (!isActive) {
      await revokeAllUserRefreshTokens(userId, conn);
    }

    await writeAuditLog(
      {
        actorId,
        entityType: 'user',
        entityId: userId,
        action: isActive ? 'activate_user' : 'deactivate_user',
        oldValue: { isActive: Number(existing.is_active) === 1 },
        newValue: { isActive },
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  if (!isActive) {
    emitUserDeactivated(userId);
  }

  return getUserDetail(userId);
}

export async function resetUserPassword(
  actorId: number,
  userId: number,
  newPassword: string,
): Promise<void> {
  const existing = await findUserWithRoleById(userId);
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const newHash = await hashPassword(newPassword);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    await updateUserPasswordAndBumpVersion(userId, newHash, conn);
    await revokeAllUserRefreshTokens(userId, conn);

    await writeAuditLog(
      {
        actorId,
        entityType: 'user',
        entityId: userId,
        action: 'admin_reset_password',
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitUserDeactivated(userId);
}
