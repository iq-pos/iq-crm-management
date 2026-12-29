import type { Request, Response } from 'express';
import { z } from 'zod';
import { getValidated } from '../middleware/validateMiddleware.js';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../repositories/notificationRepository.js';
import { AppError } from '../utils/AppError.js';

export const listNotificationsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const notificationIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid notification ID'),
  }),
};

export async function listNotificationsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { query } = getValidated<never, { page: number; limit: number }>(res);
  const page = query?.page ?? 1;
  const limit = query?.limit ?? 10;

  const result = await listUserNotifications(req.auth.userId, page, limit);
  res.json({ status: 'ok', data: result });
}

export async function markReadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid notification ID', 400, 'VALIDATION_ERROR');

  const updated = await markNotificationRead(req.auth.userId, params.id);
  if (!updated) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  res.json({ status: 'ok', message: 'Marked as read' });
}

export async function markAllReadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const count = await markAllNotificationsRead(req.auth.userId);
  res.json({ status: 'ok', data: { updatedCount: count } });
}
