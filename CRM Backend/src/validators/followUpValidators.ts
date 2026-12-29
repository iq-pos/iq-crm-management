import { z } from 'zod';

export const FOLLOW_UP_TYPES = ['call', 'whatsapp', 'email', 'visit'] as const;
export const FOLLOW_UP_STATUSES = ['pending', 'completed', 'missed'] as const;
export const FOLLOW_UP_TABS = ['all', 'today', 'upcoming', 'overdue', 'completed'] as const;

export const followUpIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid follow-up ID'),
  }),
};

export const listFollowUpsSchema = {
  query: z.object({
    tab: z.enum(FOLLOW_UP_TABS).default('all'),
    type: z.enum(FOLLOW_UP_TYPES).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createFollowUpSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    type: z.enum(FOLLOW_UP_TYPES).default('call'),
    dueAt: z.string().min(1, 'Due date & time is required'),
    notes: z.string().trim().max(3000).nullable().optional(),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateFollowUpSchema = {
  params: followUpIdParamSchema.params,
  body: z.object({
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    type: z.enum(FOLLOW_UP_TYPES).optional(),
    dueAt: z.string().min(1).optional(),
    status: z.enum(FOLLOW_UP_STATUSES).optional(),
    notes: z.string().trim().max(3000).nullable().optional(),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};
