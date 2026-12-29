import { pool } from '../config/database.js';
import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import {
  findBugById,
  generateNextBugCode,
  insertBug,
  insertBugComment,
  listBugAttachments,
  listBugComments,
  listBugs,
  softDeleteBug,
  updateBugFields,
  type BugRow,
} from '../repositories/bugRepository.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { findProjectById } from '../repositories/projectRepository.js';
import { emitNotification } from '../sockets/notificationSocket.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

function toIsoOrNull(v: Date | string | null): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

function mapBug(row: BugRow) {
  return {
    id: Number(row.id),
    bugCode: row.bug_code,
    projectId: Number(row.project_id),
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    customerId: row.customer_id !== null ? Number(row.customer_id) : null,
    customerName: row.customer_name,
    leadId: row.lead_id !== null ? Number(row.lead_id) : null,
    leadName: row.lead_name,
    title: row.title,
    description: row.description,
    stepsToReproduce: row.steps_to_reproduce,
    expectedBehavior: row.expected_behavior,
    actualBehavior: row.actual_behavior,
    environment: row.environment,
    moduleArea: row.module_area,
    severity: row.severity,
    priority: row.priority,
    status: row.status,
    reportedBy: row.reported_by !== null ? Number(row.reported_by) : null,
    reportedByName: row.reported_by_name,
    assignedTo: row.assigned_to !== null ? Number(row.assigned_to) : null,
    assignedToName: row.assigned_to_name,
    resolvedAt: toIsoOrNull(row.resolved_at),
    closedAt: toIsoOrNull(row.closed_at),
    commentsCount: Number(row.comments_count ?? 0),
    attachmentsCount: Number(row.attachments_count ?? 0),
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function getBugs(params: Parameters<typeof listBugs>[0]) {
  const { rows, total, statusSummary } = await listBugs(params);
  return {
    items: rows.map(mapBug),
    statusSummary,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getBugDetail(
  bugId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const row = await findBugById(bugId, projectContext, scopeFilter);
  if (!row) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  const [comments, attachments] = await Promise.all([
    listBugComments(bugId),
    listBugAttachments(bugId),
  ]);

  return {
    ...mapBug(row),
    comments: comments.map((c) => ({
      id: Number(c.id),
      authorId: c.author_id !== null ? Number(c.author_id) : null,
      authorName: c.author_name,
      comment: c.comment,
      isInternal: Number(c.is_internal) === 1,
      createdAt: toIsoOrNull(c.created_at) ?? new Date().toISOString(),
    })),
    attachments: attachments.map((a) => ({
      id: Number(a.id),
      bugId: Number(a.bug_id),
      originalName: a.original_name,
      mimeType: a.mime_type,
      sizeBytes: Number(a.size_bytes),
      uploadedByName: a.uploaded_by_name,
      createdAt: toIsoOrNull(a.created_at) ?? new Date().toISOString(),
    })),
  };
}

export async function createBug(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    customerId?: number | null;
    leadId?: number | null;
    title: string;
    description?: string | null;
    stepsToReproduce?: string | null;
    expectedBehavior?: string | null;
    actualBehavior?: string | null;
    environment: string;
    moduleArea?: string | null;
    severity: string;
    priority: string;
    assignedTo?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this bug report.', 400, 'PROJECT_REQUIRED');
  }

  const project = await findProjectById(targetProjectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'bugs.create',
    );
  }

  const conn = await pool.getConnection();
  let bugId = 0;
  let bugCode = '';

  try {
    await conn.beginTransaction();
    bugCode = await generateNextBugCode(targetProjectId, project.code, conn);
    bugId = await insertBug(
      {
        bugCode,
        projectId: targetProjectId,
        customerId: input.customerId ?? null,
        leadId: input.leadId ?? null,
        title: input.title,
        description: input.description ?? null,
        stepsToReproduce: input.stepsToReproduce ?? null,
        expectedBehavior: input.expectedBehavior ?? null,
        actualBehavior: input.actualBehavior ?? null,
        environment: input.environment,
        moduleArea: input.moduleArea ?? null,
        severity: input.severity,
        priority: input.priority,
        reportedBy: auth.userId,
        assignedTo: input.assignedTo ?? null,
      },
      conn,
    );

    await writeAuditLog(
      {
        actorId: auth.userId,
        entityType: 'bug',
        entityId: bugId,
        action: 'create_bug',
        newValue: { bugCode, projectId: targetProjectId, severity: input.severity },
      },
      conn,
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  if (input.assignedTo && input.assignedTo !== auth.userId) {
    const notif = await insertNotification({
      userId: input.assignedTo,
      type: 'bug_assigned',
      title: `Bug Assigned: ${bugCode}`,
      message: `${auth.fullName} assigned "${input.title}" (${input.severity}) to you.`,
      entityType: 'bug',
      entityId: bugId,
    });
    emitNotification(input.assignedTo, notif);
  }

  return getBugDetail(bugId, projectContext);
}

export async function updateBug(
  auth: AuthenticatedContext,
  bugId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: Record<string, unknown>,
) {
  const existing = await findBugById(bugId, projectContext, scopeFilter);
  if (!existing) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  await updateBugFields(bugId, {
    customer_id: input.customerId,
    lead_id: input.leadId,
    title: input.title,
    description: input.description,
    steps_to_reproduce: input.stepsToReproduce,
    expected_behavior: input.expectedBehavior,
    actual_behavior: input.actualBehavior,
    environment: input.environment,
    module_area: input.moduleArea,
    severity: input.severity,
    priority: input.priority,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'bug',
    entityId: bugId,
    action: 'update_bug',
    newValue: input,
  });

  return getBugDetail(bugId, projectContext, scopeFilter);
}

/**
 * Enforces role/permission-separated bug lifecycle:
 * - `resolved` requires `bugs.resolve` (Developer / Manager / Super Admin)
 * - `closed` or `reopened` requires `bugs.verify` (QA Tester / Manager / Super Admin)
 * - `open`, `in_progress`, `in_review` require `bugs.edit` (or `bugs.resolve`)
 */
export async function updateBugStatus(
  auth: AuthenticatedContext,
  bugId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  nextStatus: string,
) {
  const existing = await findBugById(bugId, projectContext, scopeFilter);
  if (!existing) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  if (!auth.isSuperAdmin) {
    if (nextStatus === 'resolved' && !auth.permissions.has('bugs.resolve')) {
      throw new AppError(
        'Missing required permission: bugs.resolve to mark bug as resolved.',
        403,
        'FORBIDDEN',
      );
    }
    if (
      (nextStatus === 'closed' || nextStatus === 'reopened') &&
      !auth.permissions.has('bugs.verify')
    ) {
      throw new AppError(
        'Missing required permission: bugs.verify to close or reopen a bug.',
        403,
        'FORBIDDEN',
      );
    }
    if (
      ['open', 'in_progress', 'in_review'].includes(nextStatus) &&
      !auth.permissions.has('bugs.edit') &&
      !auth.permissions.has('bugs.resolve')
    ) {
      throw new AppError('Missing required permission: bugs.edit', 403, 'FORBIDDEN');
    }
  }

  await updateBugFields(bugId, {
    status: nextStatus,
    ...(nextStatus === 'resolved' ? { resolved_at: new Date() } : {}),
    ...(nextStatus === 'closed' ? { closed_at: new Date() } : {}),
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'bug',
    entityId: bugId,
    action: 'change_bug_status',
    oldValue: { status: existing.status },
    newValue: { status: nextStatus },
  });

  // Notify reporter & assignee (except the actor)
  const recipients = new Set<number>();
  if (existing.reported_by && Number(existing.reported_by) !== auth.userId) {
    recipients.add(Number(existing.reported_by));
  }
  if (existing.assigned_to && Number(existing.assigned_to) !== auth.userId) {
    recipients.add(Number(existing.assigned_to));
  }
  for (const uid of recipients) {
    const notif = await insertNotification({
      userId: uid,
      type: 'bug_status_changed',
      title: `${existing.bug_code} → ${nextStatus.replace('_', ' ')}`,
      message: `${auth.fullName} changed "${existing.title}" to ${nextStatus.replace('_', ' ')}.`,
      entityType: 'bug',
      entityId: bugId,
    });
    emitNotification(uid, notif);
  }

  return getBugDetail(bugId, projectContext, scopeFilter);
}

export async function assignBug(
  auth: AuthenticatedContext,
  bugId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  assignedTo: number | null,
) {
  const existing = await findBugById(bugId, projectContext, scopeFilter);
  if (!existing) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  await updateBugFields(bugId, { assigned_to: assignedTo });
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'bug',
    entityId: bugId,
    action: 'assign_bug',
    oldValue: { assignedTo: existing.assigned_to },
    newValue: { assignedTo },
  });

  if (assignedTo && assignedTo !== auth.userId) {
    const notif = await insertNotification({
      userId: assignedTo,
      type: 'bug_assigned',
      title: `Bug Assigned: ${existing.bug_code}`,
      message: `${auth.fullName} assigned "${existing.title}" to you.`,
      entityType: 'bug',
      entityId: bugId,
    });
    emitNotification(assignedTo, notif);
  }

  return getBugDetail(bugId, projectContext, scopeFilter);
}

export async function deleteBug(
  auth: AuthenticatedContext,
  bugId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
) {
  const existing = await findBugById(bugId, projectContext, scopeFilter);
  if (!existing) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');
  await softDeleteBug(bugId);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'bug',
    entityId: bugId,
    action: 'delete_bug',
    oldValue: { bugCode: existing.bug_code, title: existing.title },
  });
}

export async function addBugComment(
  auth: AuthenticatedContext,
  bugId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: { comment: string; isInternal: boolean },
) {
  const existing = await findBugById(bugId, projectContext, scopeFilter);
  if (!existing) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  await insertBugComment(bugId, auth.userId, input.comment, input.isInternal);
  return getBugDetail(bugId, projectContext, scopeFilter);
}
