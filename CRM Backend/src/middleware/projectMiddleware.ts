import type { NextFunction, Request, Response } from 'express';
import {
  findProjectById,
  findProjectMembership,
  getAssignedProjectsForUser,
  getEffectivePermissionsForProjectUser,
} from '../repositories/projectRepository.js';
import { AppError } from '../utils/AppError.js';

/**
 * Resolves the active project from `X-Project-Id` header and strictly enforces
 * project membership + per-project RBAC permissions for non-Super-Admin users.
 */
export function attachProjectContext(options: { required?: boolean } = {}) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
        return;
      }

      const rawHeader = req.headers['x-project-id'];
      const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
      const trimmed = headerValue?.trim();
      const wantsAll = !trimmed || trimmed.toLowerCase() === 'all';

      // Super Admin: unrestricted across all projects
      if (req.auth.isSuperAdmin) {
        if (wantsAll) {
          req.projectContext = {
            projectId: null,
            projectCode: null,
            projectName: null,
            isAllProjects: true,
            allowedProjectIds: null,
          };
          next();
          return;
        }

        const numericId = Number(trimmed);
        if (!Number.isInteger(numericId) || numericId <= 0) {
          next(new AppError('Invalid X-Project-Id header', 400, 'INVALID_PROJECT_ID'));
          return;
        }

        const project = await findProjectById(numericId);
        if (!project) {
          next(new AppError('Project not found', 404, 'PROJECT_NOT_FOUND'));
          return;
        }

        req.projectContext = {
          projectId: Number(project.id),
          projectCode: project.code,
          projectName: project.name,
          isAllProjects: false,
          allowedProjectIds: null,
        };
        next();
        return;
      }

      // Non-Super-Admin: strictly restricted to assigned active projects
      const assigned = await getAssignedProjectsForUser(req.auth.userId, false);
      const allowedIds = assigned.map((p) => p.id);

      if (wantsAll) {
        if (options.required) {
          next(
            new AppError(
              'Please select an assigned project to perform this action.',
              400,
              'PROJECT_REQUIRED',
            ),
          );
          return;
        }

        req.projectContext = {
          projectId: null,
          projectCode: null,
          projectName: null,
          isAllProjects: false,
          allowedProjectIds: allowedIds,
        };
        next();
        return;
      }

      const numericId = Number(trimmed);
      if (!Number.isInteger(numericId) || numericId <= 0) {
        next(new AppError('Invalid X-Project-Id header', 400, 'INVALID_PROJECT_ID'));
        return;
      }

      const membership = await findProjectMembership(numericId, req.auth.userId);
      if (!membership || Number(membership.is_active) !== 1) {
        next(
          new AppError(
            'You are not assigned to this project.',
            403,
            'PROJECT_ACCESS_DENIED',
          ),
        );
        return;
      }

      // Override request-scoped permissions & dataScope with this project's RBAC!
      const projectPermissions = await getEffectivePermissionsForProjectUser(
        numericId,
        req.auth.userId,
        Number(membership.project_role_id),
        membership.role_slug,
      );

      req.auth.roleId = Number(membership.project_role_id);
      req.auth.roleSlug = membership.role_slug;
      req.auth.roleName = membership.role_name;
      req.auth.dataScope =
        membership.role_slug === 'super_admin' ? 'all' : membership.project_data_scope;
      req.auth.permissions = new Set(projectPermissions);

      req.projectContext = {
        projectId: Number(membership.project_id),
        projectCode: membership.project_code,
        projectName: membership.project_name,
        isAllProjects: false,
        allowedProjectIds: allowedIds,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Allows either global Super Admin OR a user holding the specified project-scoped
 * permission on the target `:id` project.
 */
export function requireProjectAdminOrPermission(permissionCode: string) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
        return;
      }
      if (req.auth.isSuperAdmin) {
        next();
        return;
      }

      const projectId = Number(req.params.id);
      if (!Number.isInteger(projectId) || projectId <= 0) {
        next(new AppError('Invalid project ID', 400, 'VALIDATION_ERROR'));
        return;
      }

      const membership = await findProjectMembership(projectId, req.auth.userId);
      if (!membership || Number(membership.is_active) !== 1) {
        next(
          new AppError(
            'You are not assigned to this project.',
            403,
            'PROJECT_ACCESS_DENIED',
          ),
        );
        return;
      }

      const perms = await getEffectivePermissionsForProjectUser(
        projectId,
        req.auth.userId,
        Number(membership.project_role_id),
        membership.role_slug,
      );
      if (!perms.includes(permissionCode)) {
        next(
          new AppError(
            `Missing project permission: ${permissionCode}`,
            403,
            'FORBIDDEN',
          ),
        );
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Verifies target project membership + permission when creating records in a
 * project supplied via request body (e.g. when `X-Project-Id` is omitted/`all`).
 */
export async function assertCanPerformInProject(
  userId: number,
  isSuperAdmin: boolean,
  projectId: number,
  permissionCode: string,
): Promise<void> {
  if (isSuperAdmin) return;
  const membership = await findProjectMembership(projectId, userId);
  if (!membership || Number(membership.is_active) !== 1) {
    throw new AppError(
      'You are not assigned to this project.',
      403,
      'PROJECT_ACCESS_DENIED',
    );
  }
  const perms = await getEffectivePermissionsForProjectUser(
    projectId,
    userId,
    Number(membership.project_role_id),
    membership.role_slug,
  );
  if (!perms.includes(permissionCode)) {
    throw new AppError(
      `Missing required project permission: ${permissionCode}`,
      403,
      'FORBIDDEN',
    );
  }
}
