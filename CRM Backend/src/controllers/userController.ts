import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as userService from '../services/userService.js';
import type { DataScope } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';

export async function listUsersHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    {
      search?: string;
      roleId?: number;
      isActive?: boolean;
      page: number;
      limit: number;
    }
  >(res);

  const result = await userService.getUsers(
    query ?? { page: 1, limit: 20 },
  );
  res.json({ status: 'ok', data: result });
}

export async function getUserHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid user ID', 400, 'VALIDATION_ERROR');

  const user = await userService.getUserDetail(params.id);
  res.json({ status: 'ok', data: user });
}

export async function createUserHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<{
    fullName: string;
    email: string;
    phone?: string | null;
    password: string;
    roleId: number;
    managerId?: number | null;
    dataScope: DataScope;
    isActive: boolean;
    permissions?: string[];
  }>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const created = await userService.createUser(req.auth.userId, body);
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateUserHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    {
      fullName?: string;
      phone?: string | null;
      roleId?: number;
      managerId?: number | null;
      dataScope?: DataScope;
    },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const updated = await userService.updateUser(req.auth.userId, params.id, body);
  res.json({ status: 'ok', data: updated });
}

export async function updateUserPermissionsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { permissions: string[] },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const updated = await userService.updateUserPermissions(
    req.auth.userId,
    params.id,
    body.permissions,
  );
  res.json({ status: 'ok', data: updated });
}

export async function resetUserPermissionsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid user ID', 400, 'VALIDATION_ERROR');

  const updated = await userService.resetUserPermissions(
    req.auth.userId,
    params.id,
  );
  res.json({ status: 'ok', data: updated });
}

export async function toggleUserStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { isActive: boolean },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const updated = await userService.toggleUserStatus(
    req.auth.userId,
    params.id,
    body.isActive,
  );
  res.json({ status: 'ok', data: updated });
}

export async function resetUserPasswordHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { newPassword: string },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  await userService.resetUserPassword(
    req.auth.userId,
    params.id,
    body.newPassword,
  );
  res.json({ status: 'ok', message: 'Password reset successfully' });
}
