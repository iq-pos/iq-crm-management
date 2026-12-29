import { z } from 'zod';
import { STORE_TYPES } from './leadValidators.js';

export const CUSTOMER_STATUSES = ['active', 'inactive', 'churned'] as const;

export const customerIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid customer ID'),
  }),
};

export const listCustomersSchema = {
  query: z.object({
    search: z.string().trim().max(120).optional(),
    status: z.enum(CUSTOMER_STATUSES).optional(),
    storeType: z.enum(STORE_TYPES).optional(),
    accountOwnerId: z.coerce.number().int().positive().optional(),
    sortBy: z
      .enum(['createdAt', 'updatedAt', 'businessName', 'outletCount', 'status'])
      .default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createCustomerSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    businessName: z.string().trim().min(2, 'Business name is required').max(180),
    storeType: z.enum(STORE_TYPES).default('retail'),
    outletCount: z.coerce.number().int().min(1).max(10000).default(1),
    contactName: z.string().trim().min(2, 'Contact name is required').max(120),
    phone: z.string().trim().min(6, 'Phone number is required').max(30),
    email: z.email('Enter a valid email address').nullable().optional().or(z.literal('')),
    billingAddress: z.string().trim().max(255).nullable().optional(),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    taxId: z.string().trim().max(64).nullable().optional(),
    posPlan: z.string().trim().max(100).nullable().optional(),
    status: z.enum(CUSTOMER_STATUSES).default('active'),
    accountOwnerId: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateCustomerSchema = {
  params: customerIdParamSchema.params,
  body: z.object({
    businessName: z.string().trim().min(2).max(180).optional(),
    storeType: z.enum(STORE_TYPES).optional(),
    outletCount: z.coerce.number().int().min(1).max(10000).optional(),
    contactName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    email: z.email('Enter a valid email address').nullable().optional().or(z.literal('')),
    billingAddress: z.string().trim().max(255).nullable().optional(),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    taxId: z.string().trim().max(64).nullable().optional(),
    posPlan: z.string().trim().max(100).nullable().optional(),
    status: z.enum(CUSTOMER_STATUSES).optional(),
  }),
};

export const assignCustomerOwnerSchema = {
  params: customerIdParamSchema.params,
  body: z.object({
    accountOwnerId: z.coerce.number().int().positive('Please select an account owner'),
  }),
};
