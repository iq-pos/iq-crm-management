import type { Request, Response } from 'express';
import {
  getPermissionCatalog,
  getRolesWithTemplates,
} from '../repositories/rbacRepository.js';

export async function listRolesHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const roles = await getRolesWithTemplates();
  res.json({ status: 'ok', data: roles });
}

export async function permissionCatalogHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const catalog = await getPermissionCatalog();
  res.json({ status: 'ok', data: catalog });
}
