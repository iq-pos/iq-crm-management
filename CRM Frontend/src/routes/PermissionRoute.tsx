import type { ReactNode } from 'react';
import { usePermissions } from '../hooks/usePermissions.ts';
import { UnauthorizedPage } from '../pages/Errors/UnauthorizedPage.tsx';

interface PermissionRouteProps {
  permission: string;
  children: ReactNode;
}

export function PermissionRoute({ permission, children }: PermissionRouteProps) {
  const { can } = usePermissions();

  if (!can(permission)) {
    return <UnauthorizedPage missingPermission={permission} />;
  }

  return <>{children}</>;
}
