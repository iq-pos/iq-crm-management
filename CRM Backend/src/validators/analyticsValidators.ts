import { z } from 'zod';

export const DASHBOARD_RANGES = ['30d', '90d', '6m', '1y', 'all'] as const;

export const dashboardRangeSchema = {
  query: z.object({
    range: z.enum(DASHBOARD_RANGES).default('6m'),
  }),
};

export const reportLeadsSchema = {
  query: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    status: z.string().optional(),
    storeType: z.string().optional(),
  }),
};

export const reportSalesSchema = {
  query: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    stage: z.string().optional(),
  }),
};

export const reportBugsSchema = {
  query: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    status: z.string().optional(),
    severity: z.string().optional(),
    priority: z.string().optional(),
  }),
};

export const reportExportSchema = {
  query: z.object({
    type: z.enum(['leads', 'sales', 'bugs']).default('leads'),
    format: z.enum(['csv', 'xlsx']).default('csv'),
    from: z.string().optional(),
    to: z.string().optional(),
    status: z.string().optional(),
    storeType: z.string().optional(),
    stage: z.string().optional(),
    severity: z.string().optional(),
    priority: z.string().optional(),
  }),
};
