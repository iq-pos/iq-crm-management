import { z } from 'zod';

export const idParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid user ID'),
  }),
};

export const listUsersSchema = {
  query: z.object({
    search: z.string().trim().max(100).optional(),
    roleId: z.coerce.number().int().positive().optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const createUserSchema = {
  body: z.object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.email('Please enter a valid email address'),
    phone: z.string().trim().max(30).nullable().optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128),
    roleId: z.coerce.number().int().positive('Role is required'),
    managerId: z.coerce.number().int().positive().nullable().optional(),
    dataScope: z.enum(['all', 'team', 'own']).default('own'),
    isActive: z.boolean().default(true),
    /**
     * Exact list of granted permission codes for this user.
     * When provided, overrides are computed automatically against the role default.
     */
    permissions: z.array(z.string().trim().min(1)).optional(),
  }),
};

export const updateUserSchema = {
  params: idParamSchema.params,
  body: z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    roleId: z.coerce.number().int().positive().optional(),
    managerId: z.coerce.number().int().positive().nullable().optional(),
    dataScope: z.enum(['all', 'team', 'own']).optional(),
  }),
};

export const updateUserPermissionsSchema = {
  params: idParamSchema.params,
  body: z.object({
    permissions: z.array(z.string().trim().min(1)),
  }),
};

export const toggleUserStatusSchema = {
  params: idParamSchema.params,
  body: z.object({
    isActive: z.boolean(),
  }),
};

export const resetPasswordSchema = {
  params: idParamSchema.params,
  body: z.object({
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128),
  }),
};
