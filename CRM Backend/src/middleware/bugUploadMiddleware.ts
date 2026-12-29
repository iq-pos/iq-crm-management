import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { AppError } from '../utils/AppError.js';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
} from './uploadMiddleware.js';

export const BUG_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'bugs');
mkdirSync(BUG_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, BUG_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const safeExt =
      ALLOWED_UPLOAD_MIME_TYPES.get(file.mimetype) ??
      path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (
      !ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype) ||
      !ALLOWED_EXTENSIONS.has(ext)
    ) {
      cb(
        new AppError(
          'Invalid file type. Allowed: PDF, PNG, JPG, WEBP.',
          400,
          'INVALID_FILE_TYPE',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export function uploadBugAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      next(
        new AppError(
          err.code === 'LIMIT_FILE_SIZE'
            ? 'File exceeds the 5 MB upload size limit.'
            : err.message,
          400,
          err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR',
        ),
      );
      return;
    }
    if (err) {
      next(err);
      return;
    }
    next();
  });
}
