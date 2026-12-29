import type { ReactNode } from 'react';
import { usePermissions } from '../../hooks/usePermissions.ts';

interface CanProps {
  permission?: string;
  anyOf?: string[];
  fallback?: ReactNode;
  children: ReactNode;
}

export function Can({ permission, anyOf, fallback = null, children }: CanProps) {
  const { can, canAny } = usePermissions();

  let allowed = true;
  if (permission) {
    allowed = can(permission);
  } else if (anyOf && anyOf.length > 0) {
    allowed = canAny(anyOf);
  }

  return <>{allowed ? children : fallback}</>;
}
