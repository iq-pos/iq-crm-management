import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as customerService from '../services/customerService.js';
import { AppError } from '../utils/AppError.js';

export async function listCustomersHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    {
      search?: string;
      status?: string;
      storeType?: string;
      accountOwnerId?: number;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
      page: number;
      limit: number;
    }
  >(res);

  const result = await customerService.getCustomers({
    ...(query ?? { sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 10 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function getCustomerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid customer ID', 400, 'VALIDATION_ERROR');

  const customer = await customerService.getCustomerById(
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: customer });
}

export async function createCustomerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<
    Parameters<typeof customerService.createCustomer>[2]
  >(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');

  const customer = await customerService.createCustomer(
    req.auth,
    req.projectContext,
    body,
  );
  res.status(201).json({ status: 'ok', data: customer });
}

export async function updateCustomerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof customerService.updateCustomer>[4],
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const customer = await customerService.updateCustomer(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: customer });
}

export async function reassignCustomerOwnerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { accountOwnerId: number },
    never,
    { id: number }
  >(res);
  if (!params || !body) {
    throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  }

  const customer = await customerService.reassignCustomerOwner(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.accountOwnerId,
  );
  res.json({ status: 'ok', data: customer });
}

export async function deleteCustomerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid customer ID', 400, 'VALIDATION_ERROR');

  await customerService.deleteCustomer(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', message: 'Customer deleted successfully' });
}
