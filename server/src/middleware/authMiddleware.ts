import { AccountStatus, DoctorVerificationStatus, Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { isSupabaseAuthConfigured, verifySupabaseAccessToken } from '../config/supabase.js';
import { syncOrResolveSupabaseUser } from '../services/authService.js';
import {
  clearSessionCookies,
  rotateSessionIfNeeded,
  SESSION_COOKIE_NAME,
} from '../services/sessionService.js';
import { hashSessionToken } from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';

export async function attachOptionalSession(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ') && isSupabaseAuthConfigured()) {
      const accessToken = authHeader.slice(7).trim();
      if (accessToken) {
        const sbUser = await verifySupabaseAccessToken(accessToken);
        if (sbUser) {
          const user = await syncOrResolveSupabaseUser(sbUser);
          if (
            user &&
            user.accountStatus !== AccountStatus.SUSPENDED &&
            user.accountStatus !== AccountStatus.LOCKED
          ) {
            req.authSession = {
              id: `supabase:${sbUser.id}`,
              userId: user.id,
              csrfToken: '',
              lastRotatedAt: new Date(),
              authMethod: 'bearer',
            };
            req.authUser = user;
          }
        }
      }
      return next();
    }

    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return next();
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            doctorProfile: true,
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      clearSessionCookies(res);
      return next();
    }

    if (
      session.user.accountStatus === AccountStatus.SUSPENDED ||
      session.user.accountStatus === AccountStatus.LOCKED
    ) {
      clearSessionCookies(res);
      return next();
    }

    const csrfToken = await rotateSessionIfNeeded({
      sessionId: session.id,
      lastRotatedAt: session.lastRotatedAt,
      csrfToken: session.csrfToken,
      res,
    });

    req.authSession = {
      id: session.id,
      userId: session.userId,
      csrfToken,
      lastRotatedAt: session.lastRotatedAt,
    };
    req.authUser = session.user;

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser || !req.authSession) {
    return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
  }

  if (
    req.authUser.accountStatus === AccountStatus.SUSPENDED ||
    req.authUser.accountStatus === AccountStatus.LOCKED
  ) {
    return next(
      new AppError(403, 'Account is currently unavailable.', 'ACCOUNT_UNAVAILABLE')
    );
  }

  return next();
}

export function requireVerifiedAccount(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser || !req.authSession) {
    return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
  }

  if (
    !req.authUser.emailVerified ||
    !req.authUser.phoneVerified ||
    req.authUser.accountStatus !== AccountStatus.ACTIVE
  ) {
    return next(
      new AppError(
        403,
        'Account verification (email and phone) is required before accessing protected resources.',
        'ACCOUNT_VERIFICATION_REQUIRED'
      )
    );
  }

  return next();
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      return next(
        new AppError(
          403,
          'You do not have permission to access this resource.',
          'FORBIDDEN_ROLE'
        )
      );
    }

    return next();
  };
}

/**
 * Ensures a user with role DOCTOR has also been verified by an administrator
 * before accessing clinician-only endpoints.
 */
export function requireVerifiedDoctor(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
  }

  if (req.authUser.role !== Role.DOCTOR) {
    return next(
      new AppError(403, 'Clinician authorization required.', 'FORBIDDEN_ROLE')
    );
  }

  if (
    !req.authUser.doctorProfile ||
    req.authUser.doctorProfile.verificationStatus !== DoctorVerificationStatus.VERIFIED
  ) {
    return next(
      new AppError(
        403,
        'Your medical profile is pending administrator verification. Clinician privileges are not active yet.',
        'DOCTOR_VERIFICATION_PENDING'
      )
    );
  }

  return next();
}
