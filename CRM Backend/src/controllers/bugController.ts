import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { BUG_UPLOAD_DIR } from '../middleware/bugUploadMiddleware.js';
import { getValidated } from '../middleware/validateMiddleware.js';
import {
  deleteBugAttachmentById,
  findBugAttachment,
  findBugById,
  insertBugAttachment,
} from '../repositories/bugRepository.js';
import * as bugService from '../services/bugService.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/auditLogger.js';

function safeResolveBugUpload(storedName: string): string {
  const resolved = path.resolve(BUG_UPLOAD_DIR, path.basename(storedName));
  if (!resolved.startsWith(`${BUG_UPLOAD_DIR}${path.sep}`)) {
    throw new AppError('Invalid attachment path', 400, 'INVALID_PATH');
  }
  return resolved;
}

export async function listBugsHandler(req: Request, res: Response): Promise<void> {
  const { query } = getValidated<never, Parameters<typeof bugService.getBugs>[0]>(res);
  const result = await bugService.getBugs({
    ...(query ?? { page: 1, limit: 20 }),
    projectContext: req.projectContext,
    scopeFilter: req.dataScopeFilter,
  });
  res.json({ status: 'ok', data: result });
}

export async function getBugHandler(req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid bug ID', 400, 'VALIDATION_ERROR');
  const bug = await bugService.getBugDetail(
    params.id,
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data: bug });
}

export async function createBugHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { body } = getValidated<Parameters<typeof bugService.createBug>[2]>(res);
  if (!body) throw new AppError('Invalid request body', 400, 'VALIDATION_ERROR');
  const created = await bugService.createBug(req.auth, req.projectContext, body);
  res.status(201).json({ status: 'ok', data: created });
}

export async function updateBugHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<Record<string, unknown>, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const updated = await bugService.updateBug(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.json({ status: 'ok', data: updated });
}

export async function updateBugStatusHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<{ status: string }, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const updated = await bugService.updateBugStatus(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.status,
  );
  res.json({ status: 'ok', data: updated });
}

export async function assignBugHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<{ assignedTo: number | null }, never, { id: number }>(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const updated = await bugService.assignBug(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body.assignedTo,
  );
  res.json({ status: 'ok', data: updated });
}

export async function deleteBugHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid bug ID', 400, 'VALIDATION_ERROR');
  await bugService.deleteBug(req.auth, params.id, req.projectContext, req.dataScopeFilter);
  res.json({ status: 'ok', message: 'Bug deleted' });
}

export async function addBugCommentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params, body } = getValidated<
    { comment: string; isInternal: boolean },
    never,
    { id: number }
  >(res);
  if (!params || !body) throw new AppError('Invalid request', 400, 'VALIDATION_ERROR');
  const updated = await bugService.addBugComment(
    req.auth,
    params.id,
    req.projectContext,
    req.dataScopeFilter,
    body,
  );
  res.status(201).json({ status: 'ok', data: updated });
}

export async function uploadBugAttachmentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const { params } = getValidated<never, never, { id: number }>(res);
  if (!params) throw new AppError('Invalid bug ID', 400, 'VALIDATION_ERROR');
  const file = req.file;
  if (!file) throw new AppError('Please attach a file.', 400, 'FILE_REQUIRED');

  const bug = await findBugById(params.id, req.projectContext, req.dataScopeFilter);
  if (!bug) {
    await unlink(file.path).catch(() => undefined);
    throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');
  }

  const safeName = path.basename(file.originalname).slice(0, 255);
  const newId = await insertBugAttachment({
    bugId: params.id,
    storedName: file.filename,
    originalName: safeName,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    uploadedBy: req.auth.userId,
  });

  await writeAuditLog({
    actorId: req.auth.userId,
    entityType: 'bug_attachment',
    entityId: newId,
    action: 'upload_bug_attachment',
    newValue: { bugId: params.id, originalName: safeName },
  });

  const saved = await findBugAttachment(params.id, newId);
  res.status(201).json({
    status: 'ok',
    data: {
      id: Number(saved!.id),
      bugId: Number(saved!.bug_id),
      originalName: saved!.original_name,
      mimeType: saved!.mime_type,
      sizeBytes: Number(saved!.size_bytes),
      uploadedByName: saved!.uploaded_by_name,
      createdAt:
        saved!.created_at instanceof Date
          ? saved!.created_at.toISOString()
          : new Date(saved!.created_at).toISOString(),
    },
  });
}

export async function downloadBugAttachmentHandler(req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number; attachmentId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');

  const bug = await findBugById(params.id, req.projectContext, req.dataScopeFilter);
  if (!bug) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  const attachment = await findBugAttachment(params.id, params.attachmentId);
  if (!attachment) throw new AppError('Attachment not found', 404, 'ATTACHMENT_NOT_FOUND');

  res.setHeader('Content-Type', attachment.mime_type);
  res.download(safeResolveBugUpload(attachment.stored_name), path.basename(attachment.original_name));
}

export async function deleteBugAttachmentHandler(req: Request, res: Response): Promise<void> {
  const { params } = getValidated<never, never, { id: number; attachmentId: number }>(res);
  if (!params) throw new AppError('Invalid parameters', 400, 'VALIDATION_ERROR');

  const bug = await findBugById(params.id, req.projectContext, req.dataScopeFilter);
  if (!bug) throw new AppError('Bug not found', 404, 'BUG_NOT_FOUND');

  const attachment = await findBugAttachment(params.id, params.attachmentId);
  if (!attachment) throw new AppError('Attachment not found', 404, 'ATTACHMENT_NOT_FOUND');

  await deleteBugAttachmentById(params.id, params.attachmentId);
  await unlink(safeResolveBugUpload(attachment.stored_name)).catch(() => undefined);
  res.json({ status: 'ok', message: 'Attachment deleted' });
}
