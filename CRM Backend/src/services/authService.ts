import { pool } from '../config/database.js';
import {
  findActiveRefreshToken,
  revokeAllUserRefreshTokens,
  revokeRefreshTokenByHash,
  storeRefreshToken,
  updateLastLogin,
  updateUserPasswordAndBumpVersion,
} from '../repositories/authRepository.js';
import {
  findUserWithRoleByEmail,
  findUserWithRoleById,
  getEffectivePermissionsForUser,
  getSidebarModulesForPermissions,
  type UserWithRoleRow,
} from '../repositories/rbacRepository.js';
import { getAssignedProjectsForUser } from '../repositories/projectRepository.js';
import type { SessionContextDTO } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.js';

function toIsoOrNull(val: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return new Date(val).toISOString();
}

export async function buildSessionContext(
  userRow: UserWithRoleRow,
): Promise<SessionContextDTO> {
  const userId = Number(userRow.id);
  const roleId = Number(userRow.role_id);
  const isSuperAdmin = userRow.role_slug === 'super_admin';

  const [permissions, assignedProjects] = await Promise.all([
    getEffectivePermissionsForUser(userId, roleId, userRow.role_slug),
    getAssignedProjectsForUser(userId, isSuperAdmin),
  ]);
  const sidebarModules = await getSidebarModulesForPermissions(
    permissions,
    isSuperAdmin,
  );

  return {
    user: {
      id: userId,
      fullName: userRow.full_name,
      email: userRow.email,
      phone: userRow.phone,
      roleId,
      roleSlug: userRow.role_slug,
      roleName: userRow.role_name,
      managerId: userRow.manager_id !== null ? Number(userRow.manager_id) : null,
      dataScope: isSuperAdmin ? 'all' : userRow.data_scope,
      isActive: Number(userRow.is_active) === 1,
      lastLoginAt: toIsoOrNull(userRow.last_login_at),
    },
    role: {
      id: roleId,
      slug: userRow.role_slug,
      name: userRow.role_name,
    },
    dataScope: isSuperAdmin ? 'all' : userRow.data_scope,
    isSuperAdmin,
    permissions,
    sidebarModules,
    assignedProjects,
  };
}

export async function login(email: string, password: string): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  session: SessionContextDTO;
}> {
  const userRow = await findUserWithRoleByEmail(email);

  if (!userRow) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const validPassword = await verifyPassword(password, userRow.password_hash);
  if (!validPassword) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (Number(userRow.is_active) !== 1) {
    throw new AppError(
      'Your account is deactivated. Contact the Super Admin.',
      403,
      'ACCOUNT_DEACTIVATED',
    );
  }

  const userId = Number(userRow.id);
  const accessToken = signAccessToken({
    userId,
    roleSlug: userRow.role_slug,
    tokenVersion: Number(userRow.token_version),
  });
  const refresh = signRefreshToken(userId);

  await storeRefreshToken(userId, refresh.tokenHash, refresh.expiresAt);
  await updateLastLogin(userId);

  const freshRow = (await findUserWithRoleById(userId)) ?? userRow;
  const session = await buildSessionContext(freshRow);

  return {
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
    session,
  };
}

export async function refreshSession(rawRefreshToken: string | undefined): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  session: SessionContextDTO;
}> {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token missing', 401, 'REFRESH_TOKEN_MISSING');
  }

  try {
    verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  const oldHash = hashToken(rawRefreshToken);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const stored = await findActiveRefreshToken(oldHash, conn);
    if (!stored) {
      await conn.rollback();
      throw new AppError('Refresh token revoked or expired', 401, 'INVALID_REFRESH_TOKEN');
    }

    const userId = Number(stored.user_id);
    const userRow = await findUserWithRoleById(userId, conn);

    if (!userRow || Number(userRow.is_active) !== 1) {
      await revokeRefreshTokenByHash(oldHash, conn);
      await conn.commit();
      throw new AppError('Account is inactive or no longer exists', 403, 'ACCOUNT_DEACTIVATED');
    }

    await revokeRefreshTokenByHash(oldHash, conn);
    const nextRefresh = signRefreshToken(userId);
    await storeRefreshToken(userId, nextRefresh.tokenHash, nextRefresh.expiresAt, conn);

    await conn.commit();

    const accessToken = signAccessToken({
      userId,
      roleSlug: userRow.role_slug,
      tokenVersion: Number(userRow.token_version),
    });
    const session = await buildSessionContext(userRow);

    return {
      accessToken,
      refreshToken: nextRefresh.token,
      refreshExpiresAt: nextRefresh.expiresAt,
      session,
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // already rolled back
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function logout(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  await revokeRefreshTokenByHash(hashToken(rawRefreshToken));
}

export async function getCurrentSession(userId: number): Promise<SessionContextDTO> {
  const userRow = await findUserWithRoleById(userId);
  if (!userRow || Number(userRow.is_active) !== 1) {
    throw new AppError('User not found or inactive', 401, 'UNAUTHORIZED');
  }
  return buildSessionContext(userRow);
}

export async function changeOwnPassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}> {
  const userRow = await findUserWithRoleById(userId);
  if (!userRow) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const valid = await verifyPassword(currentPassword, userRow.password_hash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(newPassword);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();
    await updateUserPasswordAndBumpVersion(userId, newHash, conn);
    await revokeAllUserRefreshTokens(userId, conn);

    const refresh = signRefreshToken(userId);
    await storeRefreshToken(userId, refresh.tokenHash, refresh.expiresAt, conn);

    await writeAuditLog(
      {
        actorId: userId,
        entityType: 'user',
        entityId: userId,
        action: 'change_password',
      },
      conn,
    );

    await conn.commit();

    const accessToken = signAccessToken({
      userId,
      roleSlug: userRow.role_slug,
      tokenVersion: Number(userRow.token_version) + 1,
    });

    return {
      accessToken,
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
