import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import {
  findCustomerById,
  getCustomerHistory,
  insertCustomer,
  listCustomers,
  softDeleteCustomer,
  updateCustomerFields,
  type CustomerRow,
  type ListCustomersParams,
} from '../repositories/customerRepository.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { findProjectById } from '../repositories/projectRepository.js';
import { findUserWithRoleById } from '../repositories/rbacRepository.js';
import { emitNotification } from '../sockets/notificationSocket.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

function toIsoOrNull(val: Date | string | null): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function mapCustomer(row: CustomerRow) {
  return {
    id: Number(row.id),
    projectId: row.project_id !== null ? Number(row.project_id) : null,
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    leadId: row.lead_id !== null ? Number(row.lead_id) : null,
    businessName: row.business_name,
    storeType: row.store_type,
    outletCount: Number(row.outlet_count),
    contactName: row.contact_name,
    phone: row.phone,
    email: row.email,
    billingAddress: row.billing_address,
    city: row.city,
    state: row.state,
    taxId: row.tax_id,
    posPlan: row.pos_plan,
    status: row.status,
    accountOwnerId:
      row.account_owner_id !== null ? Number(row.account_owner_id) : null,
    accountOwnerName: row.account_owner_name,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdByName: row.created_by_name,
    leadSource: row.lead_source,
    leadCreatedAt: toIsoOrNull(row.lead_created_at),
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function getCustomers(params: ListCustomersParams) {
  const { rows, total } = await listCustomers(params);
  return {
    items: rows.map(mapCustomer),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getCustomerById(
  customerId: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const row = await findCustomerById(customerId, projectContext, scopeFilter);
  if (!row) {
    throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  }

  const history = await getCustomerHistory(
    customerId,
    row.lead_id !== null ? Number(row.lead_id) : null,
  );

  return {
    ...mapCustomer(row),
    history,
  };
}

export async function createCustomer(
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
    billingAddress?: string | null;
    city?: string | null;
    state?: string | null;
    taxId?: string | null;
    posPlan?: string | null;
    status: string;
    accountOwnerId?: number | null;
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this customer.', 400, 'PROJECT_REQUIRED');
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
      'customers.create',
    );
  }

  let ownerId = auth.userId;
  if (input.accountOwnerId) {
    const owner = await findUserWithRoleById(input.accountOwnerId);
    if (!owner || Number(owner.is_active) !== 1) {
      throw new AppError('Account owner not found or inactive', 400, 'INVALID_OWNER');
    }
    ownerId = Number(owner.id);
  }

  const id = await insertCustomer({
    projectId: targetProjectId,
    businessName: input.businessName,
    storeType: input.storeType,
    outletCount: input.outletCount,
    contactName: input.contactName,
    phone: input.phone,
    email: input.email ? input.email.trim().toLowerCase() : null,
    billingAddress: input.billingAddress ?? null,
    city: input.city ?? null,
    state: input.state ?? null,
    taxId: input.taxId ?? null,
    posPlan: input.posPlan ?? null,
    status: input.status,
    accountOwnerId: ownerId,
    createdBy: auth.userId,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'customer',
    entityId: id,
    action: 'create_customer',
    newValue: { projectId: targetProjectId, businessName: input.businessName, accountOwnerId: ownerId },
  });

  return getCustomerById(id, projectContext);
}

export async function updateCustomer(
  auth: AuthenticatedContext,
  customerId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    businessName?: string;
    storeType?: string;
    outletCount?: number;
    contactName?: string;
    phone?: string;
    email?: string | null;
    billingAddress?: string | null;
    city?: string | null;
    state?: string | null;
    taxId?: string | null;
    posPlan?: string | null;
    status?: string;
  },
) {
  const existing = await findCustomerById(customerId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  }

  await updateCustomerFields(customerId, {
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
    billing_address: input.billingAddress,
    city: input.city,
    state: input.state,
    tax_id: input.taxId,
    pos_plan: input.posPlan,
    status: input.status,
  });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'customer',
    entityId: customerId,
    action: 'update_customer',
    newValue: input,
  });

  return getCustomerById(customerId, projectContext, scopeFilter);
}

export async function reassignCustomerOwner(
  auth: AuthenticatedContext,
  customerId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  accountOwnerId: number,
) {
  const existing = await findCustomerById(customerId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  }

  const owner = await findUserWithRoleById(accountOwnerId);
  if (!owner || Number(owner.is_active) !== 1) {
    throw new AppError('Account owner not found or inactive', 400, 'INVALID_OWNER');
  }

  await updateCustomerFields(customerId, { account_owner_id: accountOwnerId });

  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'customer',
    entityId: customerId,
    action: 'reassign_customer_owner',
    oldValue: { accountOwnerId: existing.account_owner_id },
    newValue: { accountOwnerId },
  });

  if (accountOwnerId !== auth.userId) {
    const notif = await insertNotification({
      userId: accountOwnerId,
      type: 'customer_assigned',
      title: 'Customer Account Assigned',
      message: `${auth.fullName} transferred "${existing.business_name}" to you.`,
      entityType: 'customer',
      entityId: customerId,
    });
    emitNotification(accountOwnerId, notif);
  }

  return getCustomerById(customerId, projectContext);
}

export async function deleteCustomer(
  auth: AuthenticatedContext,
  customerId: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findCustomerById(customerId, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  }

  await softDeleteCustomer(customerId);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'customer',
    entityId: customerId,
    action: 'delete_customer',
    oldValue: { businessName: existing.business_name },
  });
}
