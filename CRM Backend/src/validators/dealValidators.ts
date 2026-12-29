import { z } from 'zod';

export const DEAL_STAGES = [
  'discovery',
  'demo_scheduled',
  'proposal_sent',
  'negotiation',
  'closed_won',
  'closed_lost',
] as const;

export const dealIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid deal ID'),
  }),
};

export const listDealsSchema = {
  query: z.object({
    stage: z.enum(DEAL_STAGES).optional(),
    assignedTo: z.coerce.number().int().positive().optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createDealSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    title: z.string().trim().min(2, 'Deal title is required').max(180),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    stage: z.enum(DEAL_STAGES).default('discovery'),
    value: z.coerce.number().min(0).max(999999999).default(0),
    expectedCloseDate: z.string().nullable().optional(),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateDealSchema = {
  params: dealIdParamSchema.params,
  body: z.object({
    title: z.string().trim().min(2).max(180).optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    stage: z.enum(DEAL_STAGES).optional(),
    value: z.coerce.number().min(0).max(999999999).optional(),
    expectedCloseDate: z.string().nullable().optional(),
    assignedTo: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateDealStageSchema = {
  params: dealIdParamSchema.params,
  body: z.object({
    stage: z.enum(DEAL_STAGES),
  }),
};
