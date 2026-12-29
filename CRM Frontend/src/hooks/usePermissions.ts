import { useCallback, useMemo } from 'react';
import { NAVIGATION_ITEMS } from '../config/navigation.ts';
import { useAppSelector } from '../store/hooks.ts';

export function usePermissions() {
  const globalPermissions = useAppSelector((state) => state.auth.permissions);
  const isSuperAdmin = useAppSelector((state) => state.auth.isSuperAdmin);
  const globalDataScope = useAppSelector((state) => state.auth.dataScope);
  const assignedProjects = useAppSelector((state) => state.project.assignedProjects);
  const activeProjectId = useAppSelector((state) => state.project.activeProjectId);

  const activeProject = useMemo(() => {
    if (typeof activeProjectId !== 'number') return null;
    return assignedProjects.find((p) => p.id === activeProjectId) ?? null;
  }, [assignedProjects, activeProjectId]);

  const effectivePermissions = useMemo(() => {
    if (isSuperAdmin) return globalPermissions;
    if (activeProject) return activeProject.permissions;
    return globalPermissions;
  }, [isSuperAdmin, activeProject, globalPermissions]);

  const dataScope = isSuperAdmin
    ? 'all'
    : (activeProject?.dataScope ?? globalDataScope);

  const permissionSet = useMemo(
    () => new Set(effectivePermissions),
    [effectivePermissions],
  );

  const can = useCallback(
    (code: string) => isSuperAdmin || permissionSet.has(code),
    [isSuperAdmin, permissionSet],
  );

  const canAny = useCallback(
    (codes: string[]) =>
      isSuperAdmin || codes.some((code) => permissionSet.has(code)),
    [isSuperAdmin, permissionSet],
  );

  const permittedNavItems = useMemo(
    () =>
      NAVIGATION_ITEMS.filter(
        (item) => isSuperAdmin || permissionSet.has(item.permission),
      ),
    [isSuperAdmin, permissionSet],
  );

  const firstPermittedRoute = permittedNavItems[0]?.path ?? '/no-access';

  return {
    permissions: effectivePermissions,
    isSuperAdmin,
    dataScope,
    activeProject,
    activeProjectId,
    assignedProjects,
    can,
    canAny,
    permittedNavItems,
    firstPermittedRoute,
  };
}
