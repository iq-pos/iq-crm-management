import { z } from 'zod';

export const STORE_TYPES = [
  'retail',
  'restaurant',
  'pharmacy',
  'supermarket',
  'salon',
  'other',
] as const;

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal',
  'won',
  'lost',
] as const;

export const LEAD_PRIORITIES = ['low', 'medium', 'high'] as const;

export const leadIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid lead ID'),
  }),
};

export const listLeadsSchema = {
  query: z.object({
    search: z.string().trim().max(120).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    priority: z.enum(LEAD_PRIORITIES).optional(),
    storeType: z.enum(STORE_TYPES).optional(),
    assignedTo: z.coerce.number().int().positive().optional(),
    sortBy: z
      .enum(['createdAt', 'updatedAt', 'businessName', 'estimatedValue', 'status', 'priority'])
      .default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createLeadSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    businessName: z.string().trim().min(2, 'Business name is required').max(180),
    storeType: z.enum(STORE_TYPES).default('retail'),
    outletCount: z.coerce.number().int().min(1).max(10000).default(1),
    contactName: z.string().trim().min(2, 'Contact name is required').max(120),
    phone: z.string().trim().min(6, 'Phone number is required').max(30),
    email: z.email('Enter a valid email address').nullable().optional().or(z.literal('')),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    source: z.string().trim().min(1).max(64).default('website'),
    status: z.enum(['new', 'contacted', 'qualified', 'proposal', 'lost']).default('new'),
    priority: z.enum(LEAD_PRIORITIES).default('medium'),
    estimatedValue: z.coerce.number().min(0).max(999999999).default(0),
    notes: z.string().trim().max(5000).nullable().optional(),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateLeadSchema = {
  params: leadIdParamSchema.params,
  body: z.object({
    businessName: z.string().trim().min(2).max(180).optional(),
    storeType: z.enum(STORE_TYPES).optional(),
    outletCount: z.coerce.number().int().min(1).max(10000).optional(),
    contactName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    email: z.email('Enter a valid email address').nullable().optional().or(z.literal('')),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    source: z.string().trim().min(1).max(64).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    priority: z.enum(LEAD_PRIORITIES).optional(),
    estimatedValue: z.coerce.number().min(0).max(999999999).optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  }),
};

export const assignLeadSchema = {
  params: leadIdParamSchema.params,
  body: z.object({
    assignedTo: z.coerce.number().int().positive('Please select a sales rep'),
  }),
};

export const convertLeadSchema = {
  params: leadIdParamSchema.params,
  body: z.object({
    posPlan: z.string().trim().max(100).nullable().optional(),
    billingAddress: z.string().trim().max(255).nullable().optional(),
    taxId: z.string().trim().max(64).nullable().optional(),
    accountOwnerId: z.coerce.number().int().positive().nullable().optional(),
    createDeal: z.boolean().default(true),
    dealTitle: z.string().trim().max(180).optional(),
  }),
};
