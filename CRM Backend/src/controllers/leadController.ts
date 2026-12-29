import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as leadService from '../services/leadService.js';
import { AppError } from '../utils/AppError.js';

export async function listLeadsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    {
      search?: string;
      status?: string;
      priority?: string;
      storeType?: string;
      assignedTo?: number;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
      page: number;
      limit: number;
    }
  >(res);

  const result = await leadService.getLeads({
    ...(query ?? { sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });

  res.json({ status: 'ok', data: result });
}

export async function getLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid lead ID', 400, 'VALIDATION_ERROR');

  const lead = await leadService.getLeadById(
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: lead });
}

export async function createLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<{
    projectId?: number;
    businessName: string;
    storeType: string;
    outletCount: number;
    contactName: string;
    phone: string;
    email?: string | null;
    city?: string | null;
    state?: string | null;
    source: string;
    status: string;
    priority: string;
    estimatedValue: number;
    notes?: string | null;
    assignedTo?: number | null;
  }>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const lead = await leadService.createLead(req.auth, req.projectContext, body);
  res.status(201).json({ status: 'ok', data: lead });
}

export async function updateLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Record<string, unknown>,
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const lead = await leadService.updateLead(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body as Parameters<typeof leadService.updateLead>[4],
  );
  res.json({ status: 'ok', data: lead });
}

export async function deleteLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid lead ID', 400, 'VALIDATION_ERROR');

  await leadService.deleteLead(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Lead deleted successfully' });
}

export async function assignLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { assignedTo: number },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const lead = await leadService.assignLead(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.assignedTo,
  );
  res.json({ status: 'ok', data: lead });
}

export async function convertLeadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    {
      posPlan?: string | null;
      billingAddress?: string | null;
      taxId?: string | null;
      accountOwnerId?: number | null;
      createDeal: boolean;
      dealTitle?: string;
    },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const result = await leadService.convertLeadToCustomer(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.status(201).json({
    status: 'ok',
    message: 'Lead converted to customer successfully',
    data: result,
  });
}
