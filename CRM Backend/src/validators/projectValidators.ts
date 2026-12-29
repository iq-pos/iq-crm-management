import { z } from 'zod';

export const PROJECT_CATEGORIES = [
  'pos',
  'erp',
  'ecommerce',
  'mobile_app',
  'saas',
  'custom',
  'other',
] as const;

export const PROJECT_STATUSES = ['active', 'maintenance', 'archived'] as const;

export const projectIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid project ID'),
  }),
};

export const projectMemberParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid project ID'),
    userId: z.coerce.number().int().positive('Invalid user ID'),
  }),
};

export const listProjectsSchema = {
  query: z.object({
    search: z.string().trim().max(120).optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    category: z.enum(PROJECT_CATEGORIES).optional(),
  }),
};

export const createProjectSchema = {
  body: z.object({
    code: z
      .string()
      .trim()
      .min(2, 'Code must be 2–24 characters')
      .max(24)
      .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, - and _'),
    name: z.string().trim().min(2, 'Project name is required').max(140),
    description: z.string().trim().max(3000).nullable().optional(),
    category: z.enum(PROJECT_CATEGORIES).default('pos'),
    status: z.enum(PROJECT_STATUSES).default('active'),
    version: z.string().trim().max(40).nullable().optional(),
    basePrice: z.coerce.number().min(0).max(99999999).default(0),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
      .default('#4F46E5'),
  }),
};

export const updateProjectSchema = {
  params: projectIdParamSchema.params,
  body: z.object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(24)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
    name: z.string().trim().min(2).max(140).optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    category: z.enum(PROJECT_CATEGORIES).optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    version: z.string().trim().max(40).nullable().optional(),
    basePrice: z.coerce.number().min(0).max(99999999).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
  }),
};

export const assignProjectMemberSchema = {
  params: projectIdParamSchema.params,
  body: z.object({
    userId: z.coerce.number().int().positive('User is required'),
    projectRoleId: z.coerce.number().int().positive('Project role is required'),
    projectDataScope: z.enum(['all', 'team', 'own']).default('own'),
    permissions: z.array(z.string().trim().min(1)).optional(),
  }),
};

export const updateProjectMemberSchema = {
  params: projectMemberParamSchema.params,
  body: z.object({
    projectRoleId: z.coerce.number().int().positive().optional(),
    projectDataScope: z.enum(['all', 'team', 'own']).optional(),
    isActive: z.boolean().optional(),
    permissions: z.array(z.string().trim().min(1)).optional(),
  }),
};
