import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as quotationService from '../services/quotationService.js';
import { AppError } from '../utils/AppError.js';

export async function listQuotationsHandler(req: Request, res: Response): Promise<void> {
  const { query } = getValidated<
    never,
    { status?: string; search?: string; page: number; limit: number }
  >(res);

  const result = await quotationService.getQuotations({
    ...(query ?? { page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function getQuotationHandler(req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid quotation ID', 400, 'VALIDATION_ERROR');

  const quote = await quotationService.getQuotationById(
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: quote });
}

export async function createQuotationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof quotationService.createQuotation>[2]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const created = await quotationService.createQuotation(
    req.auth,
    req.projectContext,
    body,
  );
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateQuotationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof quotationService.updateQuotation>[4],
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await quotationService.updateQuotation(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: updated });
}

export async function updateQuotationStatusHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<{ status: string }, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');

  const updated = await quotationService.updateQuotationStatus(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.status,
  );
  res.json({ status: 'ok', data: updated });
}

export async function deleteQuotationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid quotation ID', 400, 'VALIDATION_ERROR');

  await quotationService.deleteQuotation(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Quotation deleted' });
}

export async function downloadQuotationPdfHandler(req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid quotation ID', 400, 'VALIDATION_ERROR');

  const { filename, buffer } = await quotationService.generateQuotationPdf(
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.send(buffer);
}
