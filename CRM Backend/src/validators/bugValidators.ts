import { z } from 'zod';

export const BUG_ENVIRONMENTS = ['production', 'staging', 'dev', 'client_site'] as const;
export const BUG_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const BUG_PRIORITIES = ['p1', 'p2', 'p3', 'p4'] as const;
export const BUG_STATUSES = [
  'open',
  'in_progress',
  'in_review',
  'resolved',
  'closed',
  'reopened',
] as const;

export const bugIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid bug ID'),
  }),
};

export const bugAttachmentParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid bug ID'),
    attachmentId: z.coerce.number().int().positive('Invalid attachment ID'),
  }),
};

export const listBugsSchema = {
  query: z.object({
    search: z.string().trim().max(120).optional(),
    status: z.enum(BUG_STATUSES).optional(),
    severity: z.enum(BUG_SEVERITIES).optional(),
    priority: z.enum(BUG_PRIORITIES).optional(),
    environment: z.enum(BUG_ENVIRONMENTS).optional(),
    assignedTo: z.coerce.number().int().positive().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const createBugSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    title: z.string().trim().min(3, 'Bug title is required').max(200),
    description: z.string().trim().max(5000).nullable().optional(),
    stepsToReproduce: z.string().trim().max(5000).nullable().optional(),
    expectedBehavior: z.string().trim().max(2000).nullable().optional(),
    actualBehavior: z.string().trim().max(2000).nullable().optional(),
    environment: z.enum(BUG_ENVIRONMENTS).default('production'),
    moduleArea: z.string().trim().max(100).nullable().optional(),
    severity: z.enum(BUG_SEVERITIES).default('medium'),
    priority: z.enum(BUG_PRIORITIES).default('p2'),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateBugSchema = {
  params: bugIdParamSchema.params,
  body: z.object({
    customerId: z.coerce.number().int().positive().nullable().optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    stepsToReproduce: z.string().trim().max(5000).nullable().optional(),
    expectedBehavior: z.string().trim().max(2000).nullable().optional(),
    actualBehavior: z.string().trim().max(2000).nullable().optional(),
    environment: z.enum(BUG_ENVIRONMENTS).optional(),
    moduleArea: z.string().trim().max(100).nullable().optional(),
    severity: z.enum(BUG_SEVERITIES).optional(),
    priority: z.enum(BUG_PRIORITIES).optional(),
  }),
};

export const updateBugStatusSchema = {
  params: bugIdParamSchema.params,
  body: z.object({
    status: z.enum(BUG_STATUSES),
  }),
};

export const assignBugSchema = {
  params: bugIdParamSchema.params,
  body: z.object({
    assignedTo: z.coerce.number().int().positive().nullable(),
  }),
};

export const addBugCommentSchema = {
  params: bugIdParamSchema.params,
  body: z.object({
    comment: z.string().trim().min(1, 'Comment cannot be empty').max(4000),
    isInternal: z.boolean().default(false),
  }),
};
