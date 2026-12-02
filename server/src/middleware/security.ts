import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { allowedCorsOrigins } from '../config/env.js';
import { safeEqualHex } from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      objectSrc: ["'self'", 'blob:'],
      frameSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'", 'https://*.supabase.co'],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
});

export const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow non-browser / same-origin requests without Origin header (e.g. curl/supertest)
    if (!origin) {
      return callback(null, true);
    }
    const cleanOrigin = origin.replace(/\/+$/, '');
    if (allowedCorsOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }
    return callback(new AppError(403, 'Origin not permitted by CORS policy.', 'CORS_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
});

/**
 * Validates Origin on mutating requests when provided by browsers.
 */
export function enforceSameOriginOnMutations(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.get('origin')?.replace(/\/+$/, '');
  if (!origin) {
    return next();
  }

  const requestHost = req.get('host');
  const matchesRequestHost =
    Boolean(requestHost) &&
    (origin === `https://${requestHost}` || origin === `http://${requestHost}`);

  if (!matchesRequestHost && !allowedCorsOrigins.includes(origin)) {
    return next(new AppError(403, 'Cross-site request blocked.', 'CSRF_ORIGIN_BLOCKED'));
  }

  return next();
}

/**
 * Enforces session-bound CSRF token verification for authenticated state-changing endpoints.
 */
export function requireCsrfToken(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const session = req.authSession;
  if (!session) {
    return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
  }

  // Bearer token authentication via Authorization header is not vulnerable to cookie CSRF.
  if (session.authMethod === 'bearer') {
    return next();
  }

  const headerToken = req.get('x-csrf-token');
  if (!headerToken || !safeEqualHex(headerToken, session.csrfToken)) {
    return next(new AppError(403, 'Invalid or missing CSRF token.', 'CSRF_INVALID'));
  }

  return next();
}
