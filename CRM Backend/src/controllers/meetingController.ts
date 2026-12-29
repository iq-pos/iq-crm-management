import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as meetingService from '../services/meetingService.js';
import { AppError } from '../utils/AppError.js';

export async function listMeetingsHandler(req: Request, res: Response): Promise<void> {
  const { query } = getValidated<
    never,
    { status?: string; mode?: string; search?: string; page: number; limit: number }
  >(res);

  const result = await meetingService.getMeetings({
    ...(query ?? { page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function createMeetingHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof meetingService.createMeeting>[2]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const created = await meetingService.createMeeting(req.auth, req.projectContext, body);
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateMeetingHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof meetingService.updateMeeting>[4],
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await meetingService.updateMeeting(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: updated });
}

export async function updateMeetingStatusHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<{ status: string }, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await meetingService.updateMeetingStatus(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.status,
  );
  res.json({ status: 'ok', data: updated });
}

export async function deleteMeetingHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid meeting ID', 400, 'VALIDATION_ERROR');

  await meetingService.deleteMeeting(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Meeting deleted' });
}
