import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as dealService from '../services/dealService.js';
import { AppError } from '../utils/AppError.js';

export async function listDealsHandler(req: Request, res: Response): Promise<void> {
  const { query } = getValidated<
    never,
    { stage?: string; assignedTo?: number; search?: string; page: number; limit: number }
  >(res);

  const result = await dealService.getDeals({
    ...(query ?? { page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function createDealHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof dealService.createDeal>[2]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const created = await dealService.createDeal(req.auth, req.projectContext, body);
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateDealHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof dealService.updateDeal>[4],
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await dealService.updateDeal(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: updated });
}

export async function updateDealStageHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<{ stage: string }, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await dealService.updateDealStage(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.stage,
  );
  res.json({ status: 'ok', data: updated });
}

export async function deleteDealHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid deal ID', 400, 'VALIDATION_ERROR');

  await dealService.deleteDeal(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Deal deleted' });
}
