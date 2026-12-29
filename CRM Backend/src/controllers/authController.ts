import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as authService from '../services/authService.js';
import { AppError } from '../utils/AppError.js';
import {
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../utils/tokens.js';

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { body } = getValidated<{ email: string; password: string }>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const result = await authService.login(body.email, body.password);

  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshExpiresAt),
  );

  res.json({
    status: 'ok',
    data: {
      accessToken: result.accessToken,
      ...result.session,
    },
  });
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await authService.refreshSession(rawToken);

  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshExpiresAt),
  );

  res.json({
    status: 'ok',
    data: {
      accessToken: result.accessToken,
      ...result.session,
    },
  });
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logout(rawToken);

  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  res.json({ status: 'ok', message: 'Logged out successfully' });
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const session = await authService.getCurrentSession(req.auth.userId);
  res.json({ status: 'ok', data: session });
}

export async function changePasswordHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<{
    currentPassword: string;
    newPassword: string;
  }>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const result = await authService.changeOwnPassword(
    req.auth.userId,
    body.currentPassword,
    body.newPassword,
  );

  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    getRefreshCookieOptions(result.refreshExpiresAt),
  );

  res.json({
    status: 'ok',
    message: 'Password updated successfully',
    data: { accessToken: result.accessToken },
  });
}
