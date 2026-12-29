import type { DataScope, ProjectRequestContext } from '../types/auth.js';

export interface DataScopeFilter {
  scope: DataScope;
  userId: number;
  teamUserIds: number[];
}

export function buildScopeClause(
  scopeFilter: DataScopeFilter | undefined,
  ownerColumns: string[],
): { sql: string; params: unknown[] } {
  if (!scopeFilter || scopeFilter.scope === 'all' || ownerColumns.length === 0) {
    return { sql: '1 = 1', params: [] };
  }

  if (scopeFilter.scope === 'team') {
    const ids =
      scopeFilter.teamUserIds.length > 0
        ? scopeFilter.teamUserIds
        : [scopeFilter.userId];
    const placeholders = ids.map(() => '?').join(', ');
    const parts = ownerColumns.map((col) => `${col} IN (${placeholders})`);
    const params: unknown[] = [];
    for (let i = 0; i < ownerColumns.length; i += 1) {
      params.push(...ids);
    }
    return { sql: `(${parts.join(' OR ')})`, params };
  }

  const parts = ownerColumns.map((col) => `${col} = ?`);
  const params = ownerColumns.map(() => scopeFilter.userId);
  return { sql: `(${parts.join(' OR ')})`, params };
}

/**
 * Generates strict project isolation SQL clause.
 * - Single active project: `projectCol = ?`
 * - Non-Super-Admin in multi-project mode: `projectCol IN (?, ...)` (or `1 = 0` if none assigned)
 * - Super Admin in All Projects mode: `1 = 1`
 */
export function buildProjectClause(
  projectContext: ProjectRequestContext | undefined,
  projectColumn: string,
): { sql: string; params: unknown[] } {
  if (!projectContext) {
    return { sql: '1 = 1', params: [] };
  }

  if (projectContext.projectId !== null) {
    return { sql: `${projectColumn} = ?`, params: [projectContext.projectId] };
  }

  if (projectContext.allowedProjectIds === null) {
    // Super Admin in All Projects mode
    return { sql: '1 = 1', params: [] };
  }

  if (projectContext.allowedProjectIds.length === 0) {
    return { sql: '1 = 0', params: [] };
  }

  const placeholders = projectContext.allowedProjectIds.map(() => '?').join(', ');
  return {
    sql: `${projectColumn} IN (${placeholders})`,
    params: [...projectContext.allowedProjectIds],
  };
}

export function buildProjectAndScopeClause(
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  projectColumn: string,
  ownerColumns: string[],
): { sql: string; params: unknown[] } {
  const proj = buildProjectClause(projectContext, projectColumn);
  const scope = buildScopeClause(scopeFilter, ownerColumns);
  return {
    sql: `(${proj.sql} AND ${scope.sql})`,
    params: [...proj.params, ...scope.params],
  };
}
