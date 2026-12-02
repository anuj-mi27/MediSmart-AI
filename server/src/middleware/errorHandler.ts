import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';

const DB_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1013', 'P1017', 'P2021']);

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'form';
      fieldErrors[key] = fieldErrors[key] ?? [];
      fieldErrors[key].push(issue.message);
    }

    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted fields.',
        details: fieldErrors,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    (err instanceof Prisma.PrismaClientKnownRequestError &&
      DB_UNAVAILABLE_CODES.has(err.code))
  ) {
    if (env.NODE_ENV !== 'test') {
      console.error('[db-error]', err.message.split('\n')[0]);
    }
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'Database temporarily unavailable. Please verify DATABASE_URL and ensure PostgreSQL migrations are applied.',
      },
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[server-error]', err instanceof Error ? err.message : 'Unknown error');
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred. Please try again later.',
    },
  });
}
