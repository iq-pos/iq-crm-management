import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import {
  deleteFollowUpById,
  findFollowUpById,
  insertFollowUp,
  listFollowUps,
  updateFollowUpFields,
  type FollowUpRow,
  type ListFollowUpsParams,
} from '../repositories/followUpRepository.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { findProjectById } from '../repositories/projectRepository.js';
import { emitNotification } from '../sockets/notificationSocket.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function mapFollowUp(row: FollowUpRow) {
  return {
    id: Number(row.id),
    projectId: row.project_id !== null ? Number(row.project_id) : null,
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    leadId: row.lead_id !== null ? Number(row.lead_id) : null,
    leadName: row.lead_name,
    customerId: row.customer_id !== null ? Number(row.customer_id) : null,
    customerName: row.customer_name,
    type: row.type,
    dueAt: toIso(row.due_at),
    status: row.status,
    notes: row.notes,
    reminderSent: Number(row.reminder_sent) === 1,
    assignedTo: row.assigned_to !== null ? Number(row.assigned_to) : null,
    assignedToName: row.assigned_to_name,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function normalizeMysqlDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    throw new AppError('Invalid date/time format', 400, 'INVALID_DATETIME');
  }
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export async function getFollowUps(params: ListFollowUpsParams) {
  const { rows, total, tabCounts } = await listFollowUps(params);
  return {
    items: rows.map(mapFollowUp),
    tabCounts,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function createFollowUp(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    leadId?: number | null;
    customerId?: number | null;
    type: string;
    dueAt: string;
    notes?: string | null;
    assignedTo?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this follow-up.', 400, 'PROJECT_REQUIRED');
  }
  const project = await findProjectById(targetProjectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'follow_ups.create',
    );
  }

  const assignedTo = input.assignedTo ?? auth.userId;
  const dueAtSql = normalizeMysqlDateTime(input.dueAt);

  const id = await insertFollowUp({
    projectId: targetProjectId,
    leadId: input.leadId ?? null,
    customerId: input.customerId ?? null,
    type: input.type,
    dueAt: dueAtSql,
    notes: input.notes ?? null,
    assignedTo,
    createdBy: auth.userId,
  });

  if (assignedTo !== auth.userId) {
    const notif = await insertNotification({
      userId: assignedTo,
      type: 'follow_up_assigned',
      title: 'Follow-up Assigned',
      message: `${auth.fullName} scheduled a ${input.type} follow-up for you.`,
      entityType: 'follow_up',
      entityId: id,
    });
    emitNotification(assignedTo, notif);
  }

  const row = await findFollowUpById(id, projectContext);
  return mapFollowUp(row!);
}

export async function updateFollowUp(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    leadId?: number | null;
    customerId?: number | null;
    type?: string;
    dueAt?: string;
    status?: string;
    notes?: string | null;
    assignedTo?: number | null;
  },
) {
  const existing = await findFollowUpById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Follow-up not found', 404, 'FOLLOW_UP_NOT_FOUND');
  }

  const dueAtSql = input.dueAt ? normalizeMysqlDateTime(input.dueAt) : undefined;

  await updateFollowUpFields(id, {
    lead_id: input.leadId,
    customer_id: input.customerId,
    type: input.type,
    due_at: dueAtSql,
    ...(dueAtSql ? { reminder_sent: 0 } : {}),
    status: input.status,
    notes: input.notes,
    assigned_to: input.assignedTo,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'follow_up',
    entityId: id,
    action: 'update_follow_up',
    newValue: input,
  });

  const updated = await findFollowUpById(id, projectContext, scopeFilter);
  return mapFollowUp(updated!);
}

export async function completeFollowUp(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
) {
  const existing = await findFollowUpById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Follow-up not found', 404, 'FOLLOW_UP_NOT_FOUND');
  }

  await updateFollowUpFields(id, { status: 'completed' });
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'follow_up',
    entityId: id,
    action: 'complete_follow_up',
  });

  const updated = await findFollowUpById(id, projectContext, scopeFilter);
  return mapFollowUp(updated!);
}

export async function deleteFollowUp(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findFollowUpById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Follow-up not found', 404, 'FOLLOW_UP_NOT_FOUND');
  }

  await deleteFollowUpById(id);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'follow_up',
    entityId: id,
    action: 'delete_follow_up',
  });
}
