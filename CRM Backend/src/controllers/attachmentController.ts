import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { QUOTATION_UPLOAD_DIR } from '../middleware/uploadMiddleware.js';
import { getValidated } from '../middleware/validateMiddleware.js';
import {
  deleteQuotationAttachment,
  findQuotationAttachment,
  insertQuotationAttachment,
  listQuotationAttachments,
  type AttachmentRow,
} from '../repositories/attachmentRepository.js';
import { findQuotationById } from '../repositories/quotationRepository.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';

export const attachmentParamsSchema = {
  params: z.object({
    id: z.coerce.number().int().positive('Invalid quotation ID'),
    attachmentId: z.coerce.number().int().positive('Invalid attachment ID'),
  }),
};

function mapAttachment(row: AttachmentRow) {
  return {
    id: Number(row.id),
    quotationId: Number(row.quotation_id),
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    uploadedByName: row.uploaded_by_name,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

function safeResolveUploadPath(storedName: string): string {
  const resolved = path.resolve(QUOTATION_UPLOAD_DIR, path.basename(storedName));
  if (!resolved.startsWith(`${QUOTATION_UPLOAD_DIR}${path.sep}`)) {
    throw new AppError('Invalid attachment path', 400, 'INVALID_PATH');
  }
  return resolved;
}

export async function listAttachmentsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid quotation ID', 400, 'VALIDATION_ERROR');

  const quote = await findQuotationById(params.id, req.projectContext, req.dataScopeFilter);
  if (!quote) throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');

  const rows = await listQuotationAttachments(params.id);
  res.json({ status: 'ok', data: rows.map(mapAttachment) });
}

export async function uploadAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid quotation ID', 400, 'VALIDATION_ERROR');

  const file = req.file;
  if (!file) {
    throw new AppError('Please attach a file in the "file" field.', 400, 'FILE_REQUIRED');
  }

  const quote = await findQuotationById(params.id, req.projectContext, req.dataScopeFilter);
  if (!quote) {
    await unlink(file.path).catch(() => undefined);
    throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');
  }

  const safeOriginal = path.basename(file.originalname).slice(0, 255);
  const newId = await insertQuotationAttachment({
    quotationId: params.id,
    storedName: file.filename,
    originalName: safeOriginal,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    uploadedBy: req.auth.userId,
  });

  await writeAuditLog({
    actorId: req.auth.userId,
    entityType: 'quotation_attachment',
    entityId: newId,
    action: 'upload_attachment',
    newValue: {
      quotationId: params.id,
      originalName: safeOriginal,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    },
  });

  const saved = await findQuotationAttachment(params.id, newId);
  res.status(201).json({ status: 'ok', data: mapAttachment(saved!) });
}

export async function downloadAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<never, never, { id: number; attachmentId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');

  const quote = await findQuotationById(params.id, req.projectContext, req.dataScopeFilter);
  if (!quote) throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');

  const attachment = await findQuotationAttachment(params.id, params.attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404, 'ATTACHMENT_NOT_FOUND');
  }

  const filePath = safeResolveUploadPath(attachment.stored_name);
  res.setHeader('Content-Type', attachment.mime_type);
  res.download(filePath, path.basename(attachment.original_name));
}

export async function deleteAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number; attachmentId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');

  const quote = await findQuotationById(params.id, req.projectContext, req.dataScopeFilter);
  if (!quote) throw new AppError('Quotation not found', 404, 'QUOTATION_NOT_FOUND');

  const attachment = await findQuotationAttachment(params.id, params.attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404, 'ATTACHMENT_NOT_FOUND');
  }

  await deleteQuotationAttachment(params.id, params.attachmentId);
  await unlink(safeResolveUploadPath(attachment.stored_name)).catch(() => undefined);

  await writeAuditLog({
    actorId: req.auth.userId,
    entityType: 'quotation_attachment',
    entityId: params.attachmentId,
    action: 'delete_attachment',
    oldValue: { quotationId: params.id, originalName: attachment.original_name },
  });

  res.json({ status: 'ok', message: 'Attachment deleted' });
}
