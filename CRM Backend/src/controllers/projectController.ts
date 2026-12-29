import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import * as projectService from '../services/projectService.js';
import type { DataScope } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';

export async function listProjectsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { query } = getValidated<never, { search?: string; status?: string; category?: string }>(res);
  const projects = await projectService.getProjects(
    req.auth,
    query ?? {},
    req.projectContext?.allowedProjectIds ?? null,
  );
  res.json({ status: 'ok', data: projects });
}

export async function getProjectHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid project ID', 400, 'VALIDATION_ERROR');
  const project = await projectService.getProjectById(req.auth, params.id);
  res.json({ status: 'ok', data: project });
}

export async function createProjectHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof projectService.createProject>[1]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');
  const created = await projectService.createProject(req.auth.userId, body);
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateProjectHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    Parameters<typeof projectService.updateProject>[2],
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const updated = await projectService.updateProject(req.auth.userId, params.id, body);
  res.json({ status: 'ok', data: updated });
}

export async function archiveProjectHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid project ID', 400, 'VALIDATION_ERROR');
  await projectService.archiveProject(req.auth.userId, params.id);
  res.json({ status: 'ok', message: 'Project archived' });
}

export async function listProjectMembersHandler(_req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid project ID', 400, 'VALIDATION_ERROR');
  const members = await projectService.getMembers(params.id);
  res.json({ status: 'ok', data: members });
}

export async function listProjectMemberOptionsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid project ID', 400, 'VALIDATION_ERROR');
  const options = await projectService.getMemberOptions(req.auth, params.id);
  res.json({ status: 'ok', data: options });
}

export async function assignProjectMemberHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    {
      userId: number;
      projectRoleId: number;
      projectDataScope: DataScope;
      permissions?: string[];
    },
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const members = await projectService.assignMember(req.auth.userId, params.id, body);
  res.status(201).json({ status: 'ok', data: members });
}

export async function updateProjectMemberHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    {
      projectRoleId?: number;
      projectDataScope?: DataScope;
      isActive?: boolean;
      permissions?: string[];
    },
    never,
    { id: number; userId: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const members = await projectService.updateMember(
    req.auth.userId,
    params.id,
    params.userId,
    body,
  );
  res.json({ status: 'ok', data: members });
}

export async function resetProjectMemberPermsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number; userId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');
  const result = await projectService.resetMemberPermissions(
    req.auth.userId,
    params.id,
    params.userId,
  );
  res.json({ status: 'ok', data: result });
}

export async function removeProjectMemberHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number; userId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');
  await projectService.deleteMember(req.auth.userId, params.id, params.userId);
  res.json({ status: 'ok', message: 'Member removed from project' });
}
