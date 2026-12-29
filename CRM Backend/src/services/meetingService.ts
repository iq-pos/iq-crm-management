import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import {
  deleteMeetingById,
  findMeetingById,
  insertMeeting,
  listMeetings,
  updateMeetingFields,
  type ListMeetingsParams,
  type MeetingRow,
} from '../repositories/meetingRepository.js';
import { findProjectById } from '../repositories/projectRepository.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function normalizeMysqlDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    throw new AppError('Invalid date/time format', 400, 'INVALID_DATETIME');
  }
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function mapMeeting(row: MeetingRow) {
  return {
    id: Number(row.id),
    projectId: row.project_id !== null ? Number(row.project_id) : null,
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    title: row.title,
    leadId: row.lead_id !== null ? Number(row.lead_id) : null,
    leadName: row.lead_name,
    customerId: row.customer_id !== null ? Number(row.customer_id) : null,
    customerName: row.customer_name,
    scheduledAt: toIso(row.scheduled_at),
    durationMins: Number(row.duration_mins),
    mode: row.mode,
    locationOrLink: row.location_or_link,
    status: row.status,
    notes: row.notes,
    hostId: row.host_id !== null ? Number(row.host_id) : null,
    hostName: row.host_name,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getMeetings(params: ListMeetingsParams) {
  const { rows, total } = await listMeetings(params);
  return {
    items: rows.map(mapMeeting),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function createMeeting(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    title: string;
    leadId?: number | null;
    customerId?: number | null;
    scheduledAt: string;
    durationMins: number;
    mode: string;
    locationOrLink?: string | null;
    notes?: string | null;
    hostId?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this meeting.', 400, 'PROJECT_REQUIRED');
  }
  const project = await findProjectById(targetProjectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'meetings.create',
    );
  }

  const id = await insertMeeting({
    projectId: targetProjectId,
    title: input.title,
    leadId: input.leadId ?? null,
    customerId: input.customerId ?? null,
    scheduledAt: normalizeMysqlDateTime(input.scheduledAt),
    durationMins: input.durationMins,
    mode: input.mode,
    locationOrLink: input.locationOrLink ?? null,
    notes: input.notes ?? null,
    hostId: input.hostId ?? auth.userId,
    createdBy: auth.userId,
  });

  const row = await findMeetingById(id, projectContext);
  return mapMeeting(row!);
}

export async function updateMeeting(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    title?: string;
    leadId?: number | null;
    customerId?: number | null;
    scheduledAt?: string;
    durationMins?: number;
    mode?: string;
    locationOrLink?: string | null;
    status?: string;
    notes?: string | null;
    hostId?: number | null;
  },
) {
  const existing = await findMeetingById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }

  await updateMeetingFields(id, {
    title: input.title,
    lead_id: input.leadId,
    customer_id: input.customerId,
    scheduled_at: input.scheduledAt
      ? normalizeMysqlDateTime(input.scheduledAt)
      : undefined,
    duration_mins: input.durationMins,
    mode: input.mode,
    location_or_link: input.locationOrLink,
    status: input.status,
    notes: input.notes,
    host_id: input.hostId,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'meeting',
    entityId: id,
    action: 'update_meeting',
    newValue: input,
  });

  const updated = await findMeetingById(id, projectContext, scopeFilter);
  return mapMeeting(updated!);
}

export async function updateMeetingStatus(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  status: string,
) {
  const existing = await findMeetingById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }

  await updateMeetingFields(id, { status });
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'meeting',
    entityId: id,
    action: 'update_meeting_status',
    oldValue: { status: existing.status },
    newValue: { status },
  });

  const updated = await findMeetingById(id, projectContext, scopeFilter);
  return mapMeeting(updated!);
}

export async function deleteMeeting(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findMeetingById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }
  await deleteMeetingById(id);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'meeting',
    entityId: id,
    action: 'delete_meeting',
  });
}
