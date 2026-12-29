import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { AppError } from '../utils/AppError.js';

export const QUOTATION_UPLOAD_DIR = path.resolve(
  process.cwd(),
  'uploads',
  'quotations',
);

mkdirSync(QUOTATION_UPLOAD_DIR, { recursive: true });

export const ALLOWED_UPLOAD_MIME_TYPES = new Map<string, string>([
  ['application/pdf', '.pdf'],
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, QUOTATION_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const safeExt =
      ALLOWED_UPLOAD_MIME_TYPES.get(file.mimetype) ??
      path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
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

export function uploadQuotationAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            'File exceeds the 5 MB upload size limit.',
            400,
            'FILE_TOO_LARGE',
          ),
        );
        return;
      }
      next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
      return;
    }
    if (err) {
      next(err);
      return;
    }
    next();
  });
}
