import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import {
  deleteDealById,
  findDealById,
  insertDeal,
  listDeals,
  updateDealFields,
  type DealRow,
  type ListDealsParams,
} from '../repositories/dealRepository.js';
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

function mapDeal(row: DealRow) {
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
    stage: row.stage,
    value: Number(row.value),
    expectedCloseDate: row.expected_close_date
      ? row.expected_close_date instanceof Date
        ? row.expected_close_date.toISOString().slice(0, 10)
        : String(row.expected_close_date).slice(0, 10)
      : null,
    position: Number(row.position),
    assignedTo: row.assigned_to !== null ? Number(row.assigned_to) : null,
    assignedToName: row.assigned_to_name,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getDeals(params: ListDealsParams) {
  const { rows, total, stageSummary } = await listDeals(params);
  return {
    items: rows.map(mapDeal),
    stageSummary,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function createDeal(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    title: string;
    leadId?: number | null;
    customerId?: number | null;
    stage: string;
    value: number;
    expectedCloseDate?: string | null;
    assignedTo?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this deal.', 400, 'PROJECT_REQUIRED');
  }
  const project = await findProjectById(targetProjectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'deals.create',
    );
  }

  const assignedTo = input.assignedTo ?? auth.userId;
  const id = await insertDeal({
    projectId: targetProjectId,
    title: input.title,
    leadId: input.leadId ?? null,
    customerId: input.customerId ?? null,
    stage: input.stage,
    value: input.value,
    expectedCloseDate: input.expectedCloseDate || null,
    assignedTo,
    createdBy: auth.userId,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'deal',
    entityId: id,
    action: 'create_deal',
    newValue: { projectId: targetProjectId, title: input.title, stage: input.stage, value: input.value },
  });

  const row = await findDealById(id, projectContext);
  return mapDeal(row!);
}

export async function updateDeal(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    title?: string;
    leadId?: number | null;
    customerId?: number | null;
    stage?: string;
    value?: number;
    expectedCloseDate?: string | null;
    assignedTo?: number | null;
  },
) {
  const existing = await findDealById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Deal not found', 404, 'DEAL_NOT_FOUND');
  }

  await updateDealFields(id, {
    title: input.title,
    lead_id: input.leadId,
    customer_id: input.customerId,
    stage: input.stage,
    value: input.value,
    expected_close_date:
      input.expectedCloseDate !== undefined
        ? input.expectedCloseDate || null
        : undefined,
    assigned_to: input.assignedTo,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'deal',
    entityId: id,
    action: 'update_deal',
    newValue: input,
  });

  const updated = await findDealById(id, projectContext, scopeFilter);
  return mapDeal(updated!);
}

export async function updateDealStage(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  stage: string,
) {
  const existing = await findDealById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Deal not found', 404, 'DEAL_NOT_FOUND');
  }

  await updateDealFields(id, { stage });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'deal',
    entityId: id,
    action: 'change_deal_stage',
    oldValue: { stage: existing.stage },
    newValue: { stage },
  });

  if (existing.assigned_to && Number(existing.assigned_to) !== auth.userId) {
    const ownerId = Number(existing.assigned_to);
    const notif = await insertNotification({
      userId: ownerId,
      type: 'deal_stage_changed',
      title: 'Deal Stage Updated',
      message: `"${existing.title}" moved to ${stage.replace('_', ' ')}.`,
      entityType: 'deal',
      entityId: id,
    });
    emitNotification(ownerId, notif);
  }

  const updated = await findDealById(id, projectContext, scopeFilter);
  return mapDeal(updated!);
}

export async function deleteDeal(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findDealById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Deal not found', 404, 'DEAL_NOT_FOUND');
  }
  await deleteDealById(id);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'deal',
    entityId: id,
    action: 'delete_deal',
    oldValue: { title: existing.title },
  });
}
