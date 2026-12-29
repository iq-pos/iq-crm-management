export type DataScope = 'all' | 'team' | 'own';

export interface AuthUser {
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

export interface SidebarModule {
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sortOrder: number;
}

export interface AssignedProject {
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
  sidebarModules: SidebarModule[];
}

export interface SessionPayload {
  user: AuthUser;
  role: {
    id: number;
    slug: string;
    name: string;
  };
  dataScope: DataScope;
  isSuperAdmin: boolean;
  permissions: string[];
  sidebarModules: SidebarModule[];
  assignedProjects: AssignedProject[];
}

export interface AuthResponsePayload extends SessionPayload {
  accessToken: string;
}

export interface ApiEnvelope<T> {
  status: 'ok';
  data: T;
  message?: string;
}
