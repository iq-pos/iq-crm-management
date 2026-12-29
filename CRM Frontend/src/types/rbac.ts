import type { DataScope, SidebarModule } from './auth.ts';

export interface RoleTemplate {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  defaultPermissions: string[];
}

export interface PermissionAction {
  id: number;
  action: string;
  code: string;
  description: string | null;
}

export interface PermissionCatalogModule {
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sortOrder: number;
  actions: PermissionAction[];
}

export interface UserListItem {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleSlug: string;
  roleName: string;
  managerId: number | null;
  managerName: string | null;
  dataScope: DataScope;
  isActive: boolean;
  tokenVersion: number;
  overrideCount: number;
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface UsersListResponse {
  items: UserListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface UserDetail {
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
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  roleDefaultPermissions: string[];
  overrides: Array<{ code: string; isAllowed: boolean }>;
  effectivePermissions: string[];
  sidebarModules: SidebarModule[];
}

export interface CreateUserInput {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
  roleId: number;
  managerId?: number | null;
  dataScope: DataScope;
  isActive: boolean;
  permissions?: string[];
}

export interface UpdateUserInput {
  fullName?: string;
  phone?: string | null;
  roleId?: number;
  managerId?: number | null;
  dataScope?: DataScope;
}
