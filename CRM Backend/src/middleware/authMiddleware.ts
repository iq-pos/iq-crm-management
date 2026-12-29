import type { NextFunction, Request, Response } from 'express';
import {
  findUserWithRoleById,
  getEffectivePermissionsForUser,
  getTeamUserIds,
} from '../repositories/rbacRepository.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/tokens.js';

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      next(new AppError('Invalid or expired access token', 401, 'TOKEN_EXPIRED'));
      return;
    }

    const userId = Number(decoded.sub);
    const userRow = await findUserWithRoleById(userId);

    if (!userRow || Number(userRow.is_active) !== 1) {
      next(new AppError('Account is inactive or not found', 401, 'UNAUTHORIZED'));
      return;
    }

    if (Number(userRow.token_version) !== decoded.tokenVersion) {
      next(
        new AppError(
          'Session permissions updated. Please refresh token.',
          401,
          'TOKEN_STALE',
        ),
      );
      return;
    }

    const isSuperAdmin = userRow.role_slug === 'super_admin';
    const permissions = await getEffectivePermissionsForUser(
      userId,
      Number(userRow.role_id),
      userRow.role_slug,
    );

    req.auth = {
      userId,
      fullName: userRow.full_name,
      email: userRow.email,
      roleId: Number(userRow.role_id),
      roleSlug: userRow.role_slug,
      roleName: userRow.role_name,
      managerId: userRow.manager_id !== null ? Number(userRow.manager_id) : null,
      dataScope: isSuperAdmin ? 'all' : userRow.data_scope,
      isSuperAdmin,
      tokenVersion: Number(userRow.token_version),
      permissions: new Set(permissions),
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    return;
  }

  if (!req.auth.isSuperAdmin) {
    next(
      new AppError(
        'Super Admin access is required for this resource.',
        403,
        'FORBIDDEN',
      ),
    );
    return;
  }

  next();
}

export function requirePermission(permissionCode: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    if (req.auth.isSuperAdmin || req.auth.permissions.has(permissionCode)) {
      next();
      return;
    }

    next(
      new AppError(
        `Missing required permission: ${permissionCode}`,
        403,
        'FORBIDDEN',
      ),
    );
  };
}

export function requireAnyPermission(permissionCodes: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    if (
      req.auth.isSuperAdmin ||
      permissionCodes.some((code) => req.auth!.permissions.has(code))
    ) {
      next();
      return;
    }

    next(
      new AppError(
        `Missing required permission (one of: ${permissionCodes.join(', ')})`,
        403,
        'FORBIDDEN',
      ),
    );
  };
}

/**
 * Resolves record-level data scope (`all` | `team` | `own`) for downstream repositories.
 */
export function attachDataScope() {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
        return;
      }

      if (req.auth.isSuperAdmin || req.auth.dataScope === 'all') {
        req.dataScopeFilter = {
          scope: 'all',
          userId: req.auth.userId,
          teamUserIds: [],
        };
        next();
        return;
      }

      if (req.auth.dataScope === 'team') {
        const teamUserIds = await getTeamUserIds(req.auth.userId);
        req.dataScopeFilter = {
          scope: 'team',
          userId: req.auth.userId,
          teamUserIds,
        };
        next();
        return;
      }

      req.dataScopeFilter = {
        scope: 'own',
        userId: req.auth.userId,
        teamUserIds: [req.auth.userId],
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}
