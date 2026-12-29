import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import { insertCustomer } from '../repositories/customerRepository.js';
import {
  findLeadById,
  insertLead,
  listLeads,
  lockLeadForConvert,
  softDeleteLead,
  updateLeadFields,
  type LeadRow,
  type ListLeadsParams,
} from '../repositories/leadRepository.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { findProjectById } from '../repositories/projectRepository.js';
import { findUserWithRoleById } from '../repositories/rbacRepository.js';
import { emitNotification } from '../sockets/notificationSocket.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function mapLead(row: LeadRow) {
  return {
    id: Number(row.id),
    projectId: row.project_id !== null ? Number(row.project_id) : null,
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    businessName: row.business_name,
    storeType: row.store_type,
    outletCount: Number(row.outlet_count),
    contactName: row.contact_name,
    phone: row.phone,
    email: row.email,
    city: row.city,
    state: row.state,
    source: row.source,
    status: row.status,
    priority: row.priority,
    estimatedValue: Number(row.estimated_value),
    notes: row.notes,
    assignedTo: row.assigned_to !== null ? Number(row.assigned_to) : null,
    assignedToName: row.assigned_to_name,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdByName: row.created_by_name,
    convertedCustomerId:
      row.converted_customer_id !== null
        ? Number(row.converted_customer_id)
        : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getLeads(params: ListLeadsParams) {
  const { rows, total } = await listLeads(params);
  return {
    items: rows.map(mapLead),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getLeadById(
  leadId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const row = await findLeadById(leadId, projectContext, scopeFilter);
  if (!row) {
    throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
  }
  return mapLead(row);
}

export async function createLead(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    businessName: string;
    storeType: string;
    outletCount: number;
    contactName: string;
    phone: string;
    email?: string | null;
    city?: string | null;
    state?: string | null;
    source: string;
    status: string;
    priority: string;
    estimatedValue: number;
    notes?: string | null;
    assignedTo?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this lead.', 400, 'PROJECT_REQUIRED');
  }
  const project = await findProjectById(targetProjectId);
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'leads.create',
    );
  }

  const canAssign = auth.isSuperAdmin || auth.permissions.has('leads.assign');
  let targetAssignee = auth.userId;

  if (canAssign && input.assignedTo) {
    const assignee = await findUserWithRoleById(input.assignedTo);
    if (!assignee || Number(assignee.is_active) !== 1) {
      throw new AppError('Assigned sales rep not found or inactive', 400, 'INVALID_ASSIGNEE');
    }
    targetAssignee = Number(assignee.id);
  }

  const newLeadId = await insertLead({
    projectId: targetProjectId,
    businessName: input.businessName,
    storeType: input.storeType,
    outletCount: input.outletCount,
    contactName: input.contactName,
    phone: input.phone,
    email: input.email ? input.email.trim().toLowerCase() : null,
    city: input.city ?? null,
    state: input.state ?? null,
    source: input.source,
    status: input.status,
    priority: input.priority,
    estimatedValue: input.estimatedValue,
    notes: input.notes ?? null,
    assignedTo: targetAssignee,
    createdBy: auth.userId,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'lead',
    entityId: newLeadId,
    action: 'create_lead',
    newValue: {
      projectId: targetProjectId,
      businessName: input.businessName,
      assignedTo: targetAssignee,
      estimatedValue: input.estimatedValue,
    },
  });

  if (targetAssignee !== auth.userId) {
    const notif = await insertNotification({
      userId: targetAssignee,
      type: 'lead_assigned',
      title: 'New Lead Assigned',
      message: `${auth.fullName} assigned "${input.businessName}" to you.`,
      entityType: 'lead',
      entityId: newLeadId,
    });
    emitNotification(targetAssignee, notif);
  }

  return getLeadById(newLeadId, projectContext);
}

export async function updateLead(
  auth: AuthenticatedContext,
  leadId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    businessName?: string;
    storeType?: string;
    outletCount?: number;
    contactName?: string;
    phone?: string;
    email?: string | null;
    city?: string | null;
    state?: string | null;
    source?: string;
    status?: string;
    priority?: string;
    estimatedValue?: number;
    notes?: string | null;
  },
) {
  const existing = await findLeadById(leadId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
  }

  await updateLeadFields(leadId, {
    business_name: input.businessName,
    store_type: input.storeType,
    outlet_count: input.outletCount,
    contact_name: input.contactName,
    phone: input.phone,
    email:
      input.email !== undefined
        ? input.email
          ? input.email.trim().toLowerCase()
          : null
        : undefined,
    city: input.city,
    state: input.state,
    source: input.source,
    status: input.status,
    priority: input.priority,
    estimated_value: input.estimatedValue,
    notes: input.notes,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'lead',
    entityId: leadId,
    action: 'update_lead',
    oldValue: {
      businessName: existing.business_name,
      status: existing.status,
      estimatedValue: Number(existing.estimated_value),
    },
    newValue: input,
  });

  return getLeadById(leadId, projectContext, scopeFilter);
}

export async function deleteLead(
  auth: AuthenticatedContext,
  leadId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findLeadById(leadId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
  }

  await softDeleteLead(leadId);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'lead',
    entityId: leadId,
    action: 'delete_lead',
    oldValue: { businessName: existing.business_name },
  });
}

export async function assignLead(
  auth: AuthenticatedContext,
  leadId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  assignedTo: number,
) {
  const existing = await findLeadById(leadId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
  }

  const targetUser = await findUserWithRoleById(assignedTo);
  if (!targetUser || Number(targetUser.is_active) !== 1) {
    throw new AppError('Target sales rep not found or inactive', 400, 'INVALID_ASSIGNEE');
  }

  await updateLeadFields(leadId, { assigned_to: assignedTo });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'lead',
    entityId: leadId,
    action: 'assign_lead',
    oldValue: { assignedTo: existing.assigned_to },
    newValue: { assignedTo },
  });

  if (assignedTo !== auth.userId) {
    const notif = await insertNotification({
      userId: assignedTo,
      type: 'lead_assigned',
      title: 'Lead Assigned to You',
      message: `${auth.fullName} assigned lead "${existing.business_name}" to you.`,
      entityType: 'lead',
      entityId: leadId,
    });
    emitNotification(assignedTo, notif);
  }

  return getLeadById(leadId, projectContext);
}

/**
 * Atomic transactional Lead -> Customer conversion.
 * Locks the lead row (`SELECT ... FOR UPDATE`) to guarantee double-convert
 * always returns 409 CONFLICT.
 */
export async function convertLeadToCustomer(
  auth: AuthenticatedContext,
  leadId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    posPlan?: string | null;
    billingAddress?: string | null;
    taxId?: string | null;
    accountOwnerId?: number | null;
    createDeal: boolean;
    dealTitle?: string;
  },
) {
  const conn = await pool.getConnection();
  let notificationToEmit: { userId: number; payload: unknown } | null = null;
  let newCustomerId = 0;

  try {
    await conn.beginTransaction();

    const lockedLead = await lockLeadForConvert(leadId, projectContext, scopeFilter, conn);
    if (!lockedLead) {
      throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
    }

    if (lockedLead.converted_customer_id !== null) {
      throw new AppError(
        'This lead has already been converted to a customer.',
        409,
        'ALREADY_CONVERTED',
      );
    }

    const [dupCustRows] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM customers WHERE lead_id = ? LIMIT 1',
      [leadId],
    );
    if (dupCustRows[0]) {
      throw new AppError(
        'A customer record already exists for this lead.',
        409,
        'ALREADY_CONVERTED',
      );
    }

    let ownerId =
      lockedLead.assigned_to !== null
        ? Number(lockedLead.assigned_to)
        : auth.userId;

    if (input.accountOwnerId) {
      const ownerRow = await findUserWithRoleById(input.accountOwnerId, conn);
      if (!ownerRow || Number(ownerRow.is_active) !== 1) {
        throw new AppError('Selected account owner is invalid or inactive', 400, 'INVALID_OWNER');
      }
      ownerId = Number(ownerRow.id);
    }

    const leadProjectId = lockedLead.project_id !== null ? Number(lockedLead.project_id) : null;

    newCustomerId = await insertCustomer(
      {
        projectId: leadProjectId,
        leadId,
        businessName: lockedLead.business_name,
        storeType: lockedLead.store_type,
        outletCount: Number(lockedLead.outlet_count),
        contactName: lockedLead.contact_name,
        phone: lockedLead.phone,
        email: lockedLead.email,
        billingAddress: input.billingAddress ?? null,
        city: lockedLead.city,
        state: lockedLead.state,
        taxId: input.taxId ?? null,
        posPlan: input.posPlan ?? 'IQ POS Standard',
        status: 'active',
        accountOwnerId: ownerId,
        createdBy: auth.userId,
      },
      conn,
    );

    await updateLeadFields(
      leadId,
      {
        status: 'won',
        converted_customer_id: newCustomerId,
      },
      conn,
    );

    // Attach existing lead deals to the new customer
    await conn.query(
      'UPDATE deals SET customer_id = ? WHERE lead_id = ? AND customer_id IS NULL',
      [newCustomerId, leadId],
    );

    if (input.createDeal) {
      const dealTitle =
        input.dealTitle?.trim() || `${lockedLead.business_name} Onboarding`;
      await conn.query(
        `INSERT INTO deals (project_id, title, lead_id, customer_id, stage, value, expected_close_date, position, assigned_to, created_by)
         VALUES (?, ?, ?, ?, 'closed_won', ?, UTC_DATE(), 0, ?, ?)`,
        [
          leadProjectId,
          dealTitle,
          leadId,
          newCustomerId,
          Number(lockedLead.estimated_value),
          ownerId,
          auth.userId,
        ],
      );
    }

    await writeAuditLog(
      {
        actorId: auth.userId,
        entityType: 'lead',
        entityId: leadId,
        action: 'convert_lead_to_customer',
        newValue: {
          projectId: leadProjectId,
          customerId: newCustomerId,
          accountOwnerId: ownerId,
          posPlan: input.posPlan ?? 'IQ POS Standard',
          createDeal: input.createDeal,
        },
      },
      conn,
    );

    if (ownerId !== auth.userId) {
      const notif = await insertNotification(
        {
          userId: ownerId,
          type: 'lead_converted',
          title: 'Lead Converted to Customer',
          message: `"${lockedLead.business_name}" was converted to a customer and assigned to you.`,
          entityType: 'customer',
          entityId: newCustomerId,
        },
        conn,
      );
      notificationToEmit = { userId: ownerId, payload: notif };
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  if (notificationToEmit) {
    emitNotification(notificationToEmit.userId, notificationToEmit.payload);
  }

  const updatedLead = await getLeadById(leadId, projectContext);
  return {
    lead: updatedLead,
    customerId: newCustomerId,
  };
}
