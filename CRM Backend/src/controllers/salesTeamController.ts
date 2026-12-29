import type { Request, Response } from 'express';
import * as salesTeamService from '../services/salesTeamService.js';

export async function listRepOptionsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const options = await salesTeamService.getRepOptions(req.projectContext);
  res.json({ status: 'ok', data: options });
}

export async function listSalesTeamHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const members = await salesTeamService.getSalesTeam(
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: members });
}
