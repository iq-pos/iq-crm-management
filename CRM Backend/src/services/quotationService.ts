import { pool } from '../config/database.js';
import { assertCanPerformInProject } from '../middleware/projectMiddleware.js';
import { findProjectById } from '../repositories/projectRepository.js';
import {
  deleteQuotationById,
  findQuotationById,
  generateNextQuoteNumber,
  insertQuotationHeader,
  listQuotations,
  replaceQuotationItems,
  updateQuotationFields,
  type QuotationItemRow,
  type QuotationRow,
} from '../repositories/quotationRepository.js';
import type { AuthenticatedContext, ProjectRequestContext } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';
import {
  buildQuotationPdfBuffer,
  computeQuotationTotals,
  type QuotationLineInput,
} from './quotationPdfService.js';

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function toDateOnly(val: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function mapQuotationHeader(row: QuotationRow) {
  return {
    id: Number(row.id),
    projectId: row.project_id !== null ? Number(row.project_id) : null,
    projectCode: row.project_code,
    projectName: row.project_name,
    projectColor: row.project_color,
    quoteNumber: row.quote_number,
    leadId: row.lead_id !== null ? Number(row.lead_id) : null,
    leadName: row.lead_name,
    customerId: row.customer_id !== null ? Number(row.customer_id) : null,
    customerName: row.customer_name,
    dealId: row.deal_id !== null ? Number(row.deal_id) : null,
    dealTitle: row.deal_title,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    taxRate: Number(row.tax_rate),
    taxAmount: Number(row.tax_amount),
    totalAmount: Number(row.total_amount),
    status: row.status,
    validUntil: toDateOnly(row.valid_until),
    terms: row.terms,
    createdBy: row.created_by !== null ? Number(row.created_by) : null,
    createdByName: row.created_by_name,
    itemCount: row.item_count !== undefined ? Number(row.item_count) : undefined,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapQuotationItem(item: QuotationItemRow) {
  return {
    id: Number(item.id),
    itemName: item.item_name,
    category: item.category,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unit_price),
    lineTotal: Number(item.line_total),
  };
}

export async function getQuotations(params: {
  status?: string;
  search?: string;
  page: number;
  limit: number;
  projectContext?: ProjectRequestContext;
  scopeFilter?: DataScopeFilter;
}) {
  const { rows, total } = await listQuotations(params);
  return {
    items: rows.map(mapQuotationHeader),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getQuotationById(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const found = await findQuotationById(id, projectContext, scopeFilter);
  if (!found) {
    throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
  }
  return {
    ...mapQuotationHeader(found.header),
    items: found.items.map(mapQuotationItem),
  };
}

export async function createQuotation(
  auth: AuthenticatedContext,
  projectContext: ProjectRequestContext | undefined,
  input: {
    projectId?: number;
    leadId?: number | null;
    customerId?: number | null;
    dealId?: number | null;
    discountAmount: number;
    taxRate: number;
    status: string;
    validUntil?: string | null;
    terms?: string | null;
    items: QuotationLineInput[];
  },
) {
  const targetProjectId = projectContext?.projectId ?? input.projectId;
  if (!targetProjectId) {
    throw new AppError('Please select a project for this quotation.', 400, 'PROJECT_REQUIRED');
  }
  const project = await findProjectById(targetProjectId);
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (!auth.isSuperAdmin && !projectContext?.projectId) {
    await assertCanPerformInProject(
      auth.userId,
      auth.isSuperAdmin,
      targetProjectId,
      'quotations.create',
    );
  }

  // Server-authoritative math computed BEFORE insert
  const computed = computeQuotationTotals(
    input.items,
    input.discountAmount,
    input.taxRate,
  );

  const conn = await pool.getConnection();
  let quotationId = 0;

  try {
    await conn.beginTransaction();

    const quoteNumber = await generateNextQuoteNumber(conn);
    quotationId = await insertQuotationHeader(
      {
        projectId: targetProjectId,
        quoteNumber,
        leadId: input.leadId ?? null,
        customerId: input.customerId ?? null,
        dealId: input.dealId ?? null,
        subtotal: computed.subtotal,
        discountAmount: computed.discountAmount,
        taxRate: computed.taxRate,
        taxAmount: computed.taxAmount,
        totalAmount: computed.totalAmount,
        status: input.status,
        validUntil: input.validUntil || null,
        terms: input.terms ?? null,
        createdBy: auth.userId,
      },
      conn,
    );

    await replaceQuotationItems(quotationId, computed.items, conn);

    await writeAuditLog(
      {
        actorId: auth.userId,
        entityType: 'quotation',
        entityId: quotationId,
        action: 'create_quotation',
        newValue: {
          projectId: targetProjectId,
          quoteNumber,
          itemCount: computed.items.length,
          totalAmount: computed.totalAmount,
        },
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

  return getQuotationById(quotationId, projectContext);
}

export async function updateQuotation(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  input: {
    leadId?: number | null;
    customerId?: number | null;
    dealId?: number | null;
    discountAmount?: number;
    taxRate?: number;
    status?: string;
    validUntil?: string | null;
    terms?: string | null;
    items?: QuotationLineInput[];
  },
) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const existing = await findQuotationById(id, projectContext, scopeFilter, conn);
    if (!existing) {
      throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
    }

    const effectiveItems: QuotationLineInput[] =
      input.items ??
      existing.items.map((it) => ({
        itemName: it.item_name,
        category: it.category,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unit_price),
      }));

    const effectiveDiscount =
      input.discountAmount ?? Number(existing.header.discount_amount);
    const effectiveTaxRate =
      input.taxRate ?? Number(existing.header.tax_rate);

    const computed = computeQuotationTotals(
      effectiveItems,
      effectiveDiscount,
      effectiveTaxRate,
    );

    await updateQuotationFields(
      id,
      {
        lead_id: input.leadId,
        customer_id: input.customerId,
        deal_id: input.dealId,
        subtotal: computed.subtotal,
        discount_amount: computed.discountAmount,
        tax_rate: computed.taxRate,
        tax_amount: computed.taxAmount,
        total_amount: computed.totalAmount,
        status: input.status,
        valid_until:
          input.validUntil !== undefined ? input.validUntil || null : undefined,
        terms: input.terms,
      },
      conn,
    );

    if (input.items) {
      await replaceQuotationItems(id, computed.items, conn);
    }

    await writeAuditLog(
      {
        actorId: auth.userId,
        entityType: 'quotation',
        entityId: id,
        action: 'update_quotation',
        newValue: { totalAmount: computed.totalAmount, status: input.status },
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

  return getQuotationById(id, projectContext, scopeFilter);
}

export async function updateQuotationStatus(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
  status: string,
) {
  const existing = await findQuotationById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
  }

  await updateQuotationFields(id, { status });
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'quotation',
    entityId: id,
    action: 'update_quotation_status',
    oldValue: { status: existing.header.status },
    newValue: { status },
  });

  return getQuotationById(id, projectContext, scopeFilter);
}

export async function deleteQuotation(
  auth: AuthenticatedContext,
  id: number,
  projectContext: ProjectRequestContext | undefined,
  scopeFilter: DataScopeFilter | undefined,
): Promise<void> {
  const existing = await findQuotationById(id, projectContext, scopeFilter);
  if (!existing) {
    throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
  }
  await deleteQuotationById(id);
  await writeAuditLog({
    actorId: auth.userId,
    entityType: 'quotation',
    entityId: id,
    action: 'delete_quotation',
    oldValue: { quoteNumber: existing.header.quote_number },
  });
}

export async function generateQuotationPdf(
  id: number,
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
): Promise<{ filename: string; buffer: Buffer }> {
  const found = await findQuotationById(id, projectContext, scopeFilter);
  if (!found) {
    throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
  }

  const h = found.header;
  const clientName =
    h.customer_name ?? h.lead_name ?? h.deal_title ?? 'Valued Customer';
  const clientContact = h.customer_contact ?? h.lead_contact ?? null;
  const clientPhone = h.customer_phone ?? h.lead_phone ?? null;
  const clientEmail = h.customer_email ?? h.lead_email ?? null;
  const clientCity = h.customer_city ?? h.lead_city ?? null;

  const buffer = await buildQuotationPdfBuffer({
    quoteNumber: h.quote_number,
    status: h.status,
    createdAt: toIso(h.created_at),
    validUntil: toDateOnly(h.valid_until),
    clientName,
    clientContact,
    clientPhone,
    clientEmail,
    clientCity,
    preparedBy: h.created_by_name ?? 'IQ POS Sales Team',
    subtotal: Number(h.subtotal),
    discountAmount: Number(h.discount_amount),
    taxRate: Number(h.tax_rate),
    taxAmount: Number(h.tax_amount),
    totalAmount: Number(h.total_amount),
    terms: h.terms,
    items: found.items.map((it) => ({
      itemName: it.item_name,
      category: it.category,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unit_price),
      lineTotal: Number(it.line_total),
    })),
  });

  return {
    filename: `${h.quote_number}.pdf`,
    buffer,
  };
}
