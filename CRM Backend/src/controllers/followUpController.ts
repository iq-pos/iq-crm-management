import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as followUpService from '../services/followUpService.js';
import { AppError } from '../utils/AppError.js';

export async function listFollowUpsHandler(req: Request, res: Response): Promise<void> {
  const { query } = getValidated<
    never,
    {
      tab: 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
      type?: string;
      search?: string;
      page: number;
      limit: number;
    }
  >(res);

  const result = await followUpService.getFollowUps({
    ...(query ?? { tab: 'all', page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function createFollowUpHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof followUpService.createFollowUp>[2]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const created = await followUpService.createFollowUp(
    req.auth,
    req.projectContext,
    body,
  );
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateFollowUpHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof followUpService.updateFollowUp>[4],
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await followUpService.updateFollowUp(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: updated });
}

export async function completeFollowUpHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid follow-up ID', 400, 'VALIDATION_ERROR');

  const updated = await followUpService.completeFollowUp(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: updated });
}

export async function deleteFollowUpHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid follow-up ID', 400, 'VALIDATION_ERROR');

  await followUpService.deleteFollowUp(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Follow-up deleted' });
}
