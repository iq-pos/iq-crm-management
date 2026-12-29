import { pool } from '../config/database.js';
import {
  findProjectById,
  findProjectMembership,
  getEffectivePermissionsForProjectUser,
  insertProject,
  listProjectMemberOptions,
  listProjectMembers,
  listProjectsWithMetrics,
  removeProjectMember,
  replaceProjectUserOverrides,
  softDeleteProject,
  updateProjectFields,
  upsertProjectMember,
  type ProjectRow,
} from '../repositories/projectRepository.js';
import {
  findUserWithRoleById,
  getAllPermissions,
  getRolePermissionCodes,
} from '../repositories/rbacRepository.js';
import { findRoleById } from '../repositories/userRepository.js';
import { emitProjectsUpdated } from '../sockets/notificationSocket.js';
import type { AuthenticatedContext, DataScope } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function mapProject(row: ProjectRow) {
  return {
    id: Number(row.id),
    code: row.code,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    status: row.status,
    version: row.version,
    basePrice: Number(row.base_price),
    color: row.color,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    membersCount: Number(row.members_count ?? 0),
    leadsCount: Number(row.leads_count ?? 0),
    openBugsCount: Number(row.open_bugs_count ?? 0),
    wonRevenue: Number(row.won_revenue ?? 0),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : new Date(row.updated_at).toISOString(),
  };
}

async function normalizeAndComputeOverrides(
  requestedCodes: string[],
  projectRoleId: number,
) {
  const [allPerms, roleDefaults] = await Promise.all([
    getAllPermissions(),
    getRolePermissionCodes(projectRoleId),
  ]);
  const permIdByCode = new Map(allPerms.map((p) => [p.code, Number(p.id)]));

  const unknown = requestedCodes.filter((c) => !permIdByCode.has(c));
  if (unknown.length > 0) {
    throw new AppError(`Unknown permission(s): ${unknown.join(', ')}`, 400, 'UNKNOWN_PERMISSIONS');
  }

  const desiredSet = new Set<string>(requestedCodes);
  // Auto-dependency: any non-view action implies `<module>.view`
  for (const code of Array.from(desiredSet)) {
    const [mod, action] = code.split('.');
    if (mod && action && action !== 'view') {
      const viewCode = `${mod}.view`;
      if (permIdByCode.has(viewCode)) desiredSet.add(viewCode);
    }
  }

  const defaultSet = new Set(roleDefaults);
  const overrides: Array<{ permissionId: number; isAllowed: boolean }> = [];
  for (const [code, permId] of permIdByCode.entries()) {
    const inDefault = defaultSet.has(code);
    const inDesired = desiredSet.has(code);
    if (inDesired && !inDefault) overrides.push({ permissionId: permId, isAllowed: true });
    else if (!inDesired && inDefault) overrides.push({ permissionId: permId, isAllowed: false });
  }
  return { overrides, effective: Array.from(desiredSet).sort() };
}

export async function getProjects(
  auth: AuthenticatedContext,
  filters: { search?: string; status?: string; category?: string },
  allowedProjectIds: number[] | null,
) {
  const rows = await listProjectsWithMetrics({
    ...filters,
    allowedProjectIds: auth.isSuperAdmin ? null : allowedProjectIds,
  });
  return rows.map(mapProject);
}

export async function getProjectById(
  auth: AuthenticatedContext,
  projectId: number,
) {
  const project = await findProjectById(projectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  if (!auth.isSuperAdmin) {
    const membership = await findProjectMembership(projectId, auth.userId);
    if (!membership || Number(membership.is_active) !== 1) {
      throw new AppError('You are not assigned to this project.', 403, 'PROJECT_ACCESS_DENIED');
    }
  }
  return mapProject(project);
}

export async function createProject(
  actorId: number,
  input: {
    code: string;
    name: string;
    description?: string | null;
    category: string;
    status: string;
    version?: string | null;
    basePrice: number;
    color: string;
  },
) {
  const slug = slugify(input.name) || slugify(input.code);
  const id = await insertProject({
    code: input.code.toUpperCase(),
    name: input.name,
    slug,
    description: input.description ?? null,
    category: input.category,
    status: input.status,
    version: input.version ?? null,
    basePrice: input.basePrice,
    color: input.color,
    createdBy: actorId,
  });

  await writeAuditLog({
    actorId,
    entityType: 'project',
    entityId: id,
    action: 'create_project',
    newValue: { code: input.code.toUpperCase(), name: input.name, category: input.category },
  });

  // Notify Super Admin session so Project Switcher refreshes immediately.
  emitProjectsUpdated(actorId);
  const created = await findProjectById(id);
  return mapProject(created!);
}

export async function updateProject(
  actorId: number,
  projectId: number,
  input: {
    code?: string;
    name?: string;
    description?: string | null;
    category?: string;
    status?: string;
    version?: string | null;
    basePrice?: number;
    color?: string;
  },
) {
  const existing = await findProjectById(projectId);
  if (!existing) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  await updateProjectFields(projectId, {
    code: input.code ? input.code.toUpperCase() : undefined,
    name: input.name,
    slug: input.name ? slugify(input.name) : undefined,
    description: input.description,
    category: input.category,
    status: input.status,
    version: input.version,
    base_price: input.basePrice,
    color: input.color,
  });

  await writeAuditLog({
    actorId,
    entityType: 'project',
    entityId: projectId,
    action: 'update_project',
    newValue: input,
  });

  emitProjectsUpdated(actorId);
  const updated = await findProjectById(projectId);
  return mapProject(updated!);
}

export async function archiveProject(actorId: number, projectId: number) {
  const existing = await findProjectById(projectId);
  if (!existing) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  const members = await listProjectMembers(projectId);
  await softDeleteProject(projectId);
  await writeAuditLog({
    actorId,
    entityType: 'project',
    entityId: projectId,
    action: 'archive_project',
    oldValue: { code: existing.code, name: existing.name },
  });

  emitProjectsUpdated(actorId);
  for (const m of members) emitProjectsUpdated(m.userId);
}

export async function getMembers(projectId: number) {
  const project = await findProjectById(projectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  return listProjectMembers(projectId);
}

export async function getMemberOptions(
  auth: AuthenticatedContext,
  projectId: number,
) {
  const project = await findProjectById(projectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  if (!auth.isSuperAdmin) {
    const membership = await findProjectMembership(projectId, auth.userId);
    if (!membership || Number(membership.is_active) !== 1) {
      throw new AppError(
        'You are not assigned to this project.',
        403,
        'PROJECT_ACCESS_DENIED',
      );
    }
  }
  return listProjectMemberOptions(projectId);
}

export async function assignMember(
  actorId: number,
  projectId: number,
  input: {
    userId: number;
    projectRoleId: number;
    projectDataScope: DataScope;
    permissions?: string[];
  },
) {
  const [project, user, role] = await Promise.all([
    findProjectById(projectId),
    findUserWithRoleById(input.userId),
    findRoleById(input.projectRoleId),
  ]);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  if (!role) throw new AppError('Role not found', 400, 'INVALID_ROLE');

  let computedOverrides: Array<{ permissionId: number; isAllowed: boolean }> = [];
  if (role.slug !== 'super_admin' && input.permissions !== undefined) {
    const res = await normalizeAndComputeOverrides(input.permissions, role.id);
    computedOverrides = res.overrides;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await upsertProjectMember(
      {
        projectId,
        userId: input.userId,
        projectRoleId: role.id,
        projectDataScope: role.slug === 'super_admin' ? 'all' : input.projectDataScope,
        isActive: true,
        assignedBy: actorId,
      },
      conn,
    );
    await replaceProjectUserOverrides(
      projectId,
      input.userId,
      computedOverrides,
      actorId,
      conn,
    );
    await writeAuditLog(
      {
        actorId,
        entityType: 'project_member',
        entityId: projectId,
        action: 'assign_project_member',
        newValue: {
          userId: input.userId,
          projectRole: role.slug,
          projectDataScope: input.projectDataScope,
          overrideCount: computedOverrides.length,
        },
      },
      conn,
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitProjectsUpdated(input.userId);
  return listProjectMembers(projectId);
}

export async function updateMember(
  actorId: number,
  projectId: number,
  userId: number,
  input: {
    projectRoleId?: number;
    projectDataScope?: DataScope;
    isActive?: boolean;
    permissions?: string[];
  },
) {
  const existing = await findProjectMembership(projectId, userId);
  if (!existing) throw new AppError('User is not assigned to this project', 404, 'MEMBER_NOT_FOUND');

  const nextRoleId = input.projectRoleId ?? Number(existing.project_role_id);
  const role = await findRoleById(nextRoleId);
  if (!role) throw new AppError('Role not found', 400, 'INVALID_ROLE');

  const nextScope =
    role.slug === 'super_admin'
      ? 'all'
      : (input.projectDataScope ?? existing.project_data_scope);
  const nextActive = input.isActive ?? Number(existing.is_active) === 1;

  let overrideUpdate: Array<{ permissionId: number; isAllowed: boolean }> | null = null;
  if (role.slug === 'super_admin') {
    overrideUpdate = [];
  } else if (input.permissions !== undefined) {
    const res = await normalizeAndComputeOverrides(input.permissions, role.id);
    overrideUpdate = res.overrides;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await upsertProjectMember(
      {
        projectId,
        userId,
        projectRoleId: role.id,
        projectDataScope: nextScope,
        isActive: nextActive,
        assignedBy: actorId,
      },
      conn,
    );
    if (overrideUpdate !== null) {
      await replaceProjectUserOverrides(
        projectId,
        userId,
        overrideUpdate,
        actorId,
        conn,
      );
    }
    await writeAuditLog(
      {
        actorId,
        entityType: 'project_member',
        entityId: projectId,
        action: 'update_project_member',
        newValue: {
          userId,
          projectRole: role.slug,
          projectDataScope: nextScope,
          isActive: nextActive,
        },
      },
      conn,
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitProjectsUpdated(userId);
  return listProjectMembers(projectId);
}

export async function resetMemberPermissions(
  actorId: number,
  projectId: number,
  userId: number,
) {
  const existing = await findProjectMembership(projectId, userId);
  if (!existing) throw new AppError('User is not assigned to this project', 404, 'MEMBER_NOT_FOUND');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await replaceProjectUserOverrides(projectId, userId, [], actorId, conn);
    await writeAuditLog(
      {
        actorId,
        entityType: 'project_member',
        entityId: projectId,
        action: 'reset_project_member_permissions',
        newValue: { userId },
      },
      conn,
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitProjectsUpdated(userId);
  const perms = await getEffectivePermissionsForProjectUser(
    projectId,
    userId,
    Number(existing.project_role_id),
    existing.role_slug,
  );
  return { userId, projectId, effectivePermissions: perms };
}

export async function deleteMember(
  actorId: number,
  projectId: number,
  userId: number,
) {
  const existing = await findProjectMembership(projectId, userId);
  if (!existing) throw new AppError('User is not assigned to this project', 404, 'MEMBER_NOT_FOUND');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await removeProjectMember(projectId, userId, conn);
    await writeAuditLog(
      {
        actorId,
        entityType: 'project_member',
        entityId: projectId,
        action: 'remove_project_member',
        oldValue: { userId },
      },
      conn,
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  emitProjectsUpdated(userId);
}
