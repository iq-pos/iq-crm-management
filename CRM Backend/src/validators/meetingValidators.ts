import { z } from 'zod';

export const MEETING_MODES = ['online', 'in_person'] as const;
export const MEETING_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;

export const meetingIdParamSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid meeting ID'),
  }),
};

export const listMeetingsSchema = {
  query: z.object({
    status: z.enum(MEETING_STATUSES).optional(),
    mode: z.enum(MEETING_MODES).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};

export const createMeetingSchema = {
  body: z.object({
    projectId: z.coerce.number().int().positive().optional(),
    title: z.string().trim().min(2, 'Meeting title is required').max(180),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    scheduledAt: z.string().min(1, 'Scheduled date & time is required'),
    durationMins: z.coerce.number().int().min(5).max(480).default(30),
    mode: z.enum(MEETING_MODES).default('online'),
    locationOrLink: z.string().trim().max(255).nullable().optional(),
    notes: z.string().trim().max(3000).nullable().optional(),
    hostId: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateMeetingSchema = {
  params: meetingIdParamSchema.params,
  body: z.object({
    title: z.string().trim().min(2).max(180).optional(),
    leadId: z.coerce.number().int().positive().nullable().optional(),
    customerId: z.coerce.number().int().positive().nullable().optional(),
    scheduledAt: z.string().min(1).optional(),
    durationMins: z.coerce.number().int().min(5).max(480).optional(),
    mode: z.enum(MEETING_MODES).optional(),
    locationOrLink: z.string().trim().max(255).nullable().optional(),
    status: z.enum(MEETING_STATUSES).optional(),
    notes: z.string().trim().max(3000).nullable().optional(),
    hostId: z.coerce.number().int().positive().nullable().optional(),
  }),
};

export const updateMeetingStatusSchema = {
  params: meetingIdParamSchema.params,
  body: z.object({
    status: z.enum(MEETING_STATUSES),
  }),
};
