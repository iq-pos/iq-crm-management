import { z } from 'zod';

export const QUOTATION_STATUSES = [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
] as const;

export const ITEM_CATEGORIES = [
  'hardware',
  'software',
  'amc',
  'setup',
  'other',
] as const;

export const quotationItemSchema = z.object({
  itemName: z.string().trim().min(2, 'Item name is required').max(180),
  category: z.enum(ITEM_CATEGORIES).default('software'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(100000),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative').max(99999999),
});

export const quotationIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid quotation ID'),
  }),
};

export const listQuotationsSchema = {
  query: z.object({
    status: z.enum(QUOTATION_STATUSES).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createQuotationSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    dealId: z.coerce.number().int().positive().nullable().optional(),
    discountAmount: z.coerce.number().min(0).default(0),
    taxRate: z.coerce.number().min(0).max(100).default(18),
    status: z.enum(QUOTATION_STATUSES).default('draft'),
    validUntil: z.string().nullable().optional(),
    terms: z.string().trim().max(4000).nullable().optional(),
    items: z
      .array(quotationItemSchema)
      .min(1, 'At least one quotation line item is required')
      .max(100),
  }),
};

export const updateQuotationSchema = {
  params: quotationIdParamSchema.params,
  body: z.object({
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    dealId: z.coerce.number().int().positive().nullable().optional(),
    discountAmount: z.coerce.number().min(0).optional(),
    taxRate: z.coerce.number().min(0).max(100).optional(),
    status: z.enum(QUOTATION_STATUSES).optional(),
    validUntil: z.string().nullable().optional(),
    terms: z.string().trim().max(4000).nullable().optional(),
    items: z.array(quotationItemSchema).min(1).max(100).optional(),
  }),
};

export const updateQuotationStatusSchema = {
  params: quotationIdParamSchema.params,
  body: z.object({
    status: z.enum(QUOTATION_STATUSES),
  }),
};
