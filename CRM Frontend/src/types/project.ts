import type { DataScope } from './auth.ts';

export type ProjectCategory =
  | 'pos'
  | 'erp'
  | 'ecommerce'
  | 'mobile_app'
  | 'saas'
  | 'custom'
  | 'other';

export type ProjectStatus = 'active' | 'maintenance' | 'archived';

export interface Project {
  id: number;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  category: ProjectCategory;
  status: ProjectStatus;
  version: string | null;
  basePrice: number;
  color: string;
  membersCount: number;
  leadsCount: number;
  openBugsCount: number;
  wonRevenue: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectFormPayload {
  code: string;
  name: string;
  description?: string | null;
  category: ProjectCategory;
  status: ProjectStatus;
  version?: string | null;
  basePrice: number;
  color: string;
}

export interface ProjectMember {
  projectId: number;
  userId: number;
  fullName: string;
  email: string;
  projectRoleId: number;
  roleSlug: string;
  roleName: string;
  projectDataScope: DataScope;
  isActive: boolean;
  assignedAt: string;
  overrideCount: number;
  roleDefaultPermissions: string[];
  effectivePermissions: string[];
}

export interface ProjectMemberOption {
  id: number;
  fullName: string;
  roleName: string;
  roleSlug: string;
}

export const PROJECT_CATEGORY_OPTIONS: Array<{
  value: ProjectCategory;
  label: string;
}> = [
  { value: 'pos', label: 'POS System' },
  { value: 'erp', label: 'ERP / Inventory' },
  { value: 'ecommerce', label: 'E-Commerce' },
  { value: 'mobile_app', label: 'Mobile App' },
  { value: 'saas', label: 'SaaS Platform' },
  { value: 'custom', label: 'Custom Software' },
  { value: 'other', label: 'Other' },
];

export const PROJECT_STATUS_OPTIONS: Array<{
  value: ProjectStatus;
  label: string;
}> = [
  { value: 'active', label: 'Active' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'archived', label: 'Archived' },
];

export const PROJECT_COLOR_PRESETS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#0f766e',
];
