export type DataScope = 'all' | 'team' | 'own';

export interface AuthUserDTO {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleSlug: string;
  roleName: string;
  managerId: number | null;
  dataScope: DataScope;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface SidebarModuleDTO {
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sortOrder: number;
}

export interface AssignedProjectDTO {
  id: number;
  code: string;
  name: string;
  slug: string;
  category: string;
  status: string;
  color: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  dataScope: DataScope;
  permissions: string[];
  sidebarModules: SidebarModuleDTO[];
}

export interface SessionContextDTO {
  user: AuthUserDTO;
  role: {
    id: number;
    slug: string;
    name: string;
  };
  dataScope: DataScope;
  isSuperAdmin: boolean;
  permissions: string[];
  sidebarModules: SidebarModuleDTO[];
  assignedProjects: AssignedProjectDTO[];
}

export interface ProjectRequestContext {
  /** Selected numeric project ID, or null when viewing "All Projects" (Super Admin or cross-project list). */
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  isAllProjects: boolean;
  /** null means unrestricted (Super Admin); number[] means strictly assigned project IDs. */
  allowedProjectIds: number[] | null;
}

export interface AuthenticatedContext {
  userId: number;
  fullName: string;
  email: string;
  roleId: number;
  roleSlug: string;
  roleName: string;
  managerId: number | null;
  dataScope: DataScope;
  isSuperAdmin: boolean;
  tokenVersion: number;
  permissions: Set<string>;
  teamUserIds?: number[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
      projectContext?: ProjectRequestContext;
      dataScopeFilter?: {
        scope: DataScope;
        userId: number;
        teamUserIds: number[];
      };
    }
  }
}
