import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { AppError } from '../utils/AppError.js';

export interface RequestValidationSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

export interface ValidatedRequestData<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

/**
 * Express 5 safe Zod validator middleware.
 * Stores parsed payloads on `res.locals.validated` instead of mutating
 * read-only `req.query`.
 */
export function validate(schemas: RequestValidationSchemas) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const validated: ValidatedRequestData = {};
    const errors: Array<{ location: string; path: string; message: string }> = [];

    const targets: Array<['body' | 'query' | 'params', unknown]> = [
      ['body', req.body],
      ['query', req.query],
      ['params', req.params],
    ];

    for (const [key, value] of targets) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = await schema.safeParseAsync(value);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            location: key,
            path: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        validated[key] = result.data;
      }
    }

    if (errors.length > 0) {
      next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors));
      return;
    }

    res.locals.validated = validated;
    next();
  };
}

export function getValidated<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
>(res: Response): ValidatedRequestData<TBody, TQuery, TParams> {
  return (res.locals.validated ?? {}) as ValidatedRequestData<
    TBody,
    TQuery,
    TParams
  >;
}
