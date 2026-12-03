import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';

const DB_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1013', 'P1017', 'P2021']);

function sanitizeErrorMessage(raw: string): string {
  return raw
    .split('\n')[0]
    .replace(/postgresql:\/\/[^\s]+/gi, '[REDACTED_DB_URI]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 300);
}

function logSafeServerError(tag: string, req: Request, err: unknown, extra?: Record<string, unknown>) {
  if (env.NODE_ENV === 'test') return;
  const message = err instanceof Error ? sanitizeErrorMessage(err.message) : 'Unknown error';
  const name = err instanceof Error ? err.name : typeof err;
  console.error(tag, {
    method: req.method,
    path: req.path,
    name,
    message,
    ...extra,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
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

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    logSafeServerError('[db-unique-conflict]', req, err, { prismaCode: err.code });
    res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message:
          'Unable to complete registration with the provided details. Please verify your information or sign in.',
      },
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    (err instanceof Prisma.PrismaClientKnownRequestError &&
      DB_UNAVAILABLE_CODES.has(err.code))
  ) {
    logSafeServerError('[db-unavailable]', req, err, {
      prismaCode: err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined,
    });
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'Database temporarily unavailable. Please verify DATABASE_URL and ensure PostgreSQL migrations are applied.',
      },
    });
    return;
  }

  logSafeServerError('[server-error]', req, err);

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred. Please try again later.',
    },
  });
}
