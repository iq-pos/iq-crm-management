import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

interface MysqlLikeError extends Error {
  code?: string;
  errno?: number;
  status?: number;
  type?: string;
}

/**
 * Express 5 catch-all 404 handler (uses app.use, never app.get('*')).
 */
export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(
    new AppError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      404,
      'NOT_FOUND',
    ),
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      status: 'error',
      code: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      status: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const typedErr = err as MysqlLikeError | undefined;

  if (typedErr?.type === 'entity.parse.failed' && typedErr.status === 400) {
    res.status(400).json({
      status: 'error',
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body',
    });
    return;
  }

  if (typedErr?.code === 'ER_DUP_ENTRY') {
    res.status(409).json({
      status: 'error',
      code: 'DUPLICATE_ENTRY',
      message: 'A record with this unique value already exists',
    });
    return;
  }

  if (typedErr?.code === 'ER_NO_REFERENCED_ROW_2') {
    res.status(400).json({
      status: 'error',
      code: 'INVALID_REFERENCE',
      message: 'Referenced record does not exist',
    });
    return;
  }

  console.error('[Error]', err);

  const isDev = env.NODE_ENV !== 'production';
  res.status(500).json({
    status: 'error',
    code: 'INTERNAL_ERROR',
    message: 'Internal server error',
    ...(isDev && err instanceof Error ? { debug: err.message } : {}),
  });
}
