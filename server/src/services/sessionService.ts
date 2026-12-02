import type { Response } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { generateRandomToken, hashSessionToken } from '../utils/crypto.js';

export const SESSION_COOKIE_NAME = 'medismart_sid';
export const CSRF_COOKIE_NAME = 'medismart_csrf';

function getSessionExpirationDate(): Date {
  return new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
}

export function setSessionCookies(res: Response, rawSessionToken: string, csrfToken: string): void {
  const isProd = env.NODE_ENV === 'production';
  const sameSite: 'none' | 'lax' = env.CROSS_SITE_COOKIES ? 'none' : 'lax';
  const secure = isProd || env.CROSS_SITE_COOKIES;
  const maxAgeMs = env.SESSION_TTL_HOURS * 60 * 60 * 1000;

  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: maxAgeMs,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    path: '/',
    maxAge: maxAgeMs,
  });
}

export function clearSessionCookies(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  const sameSite: 'none' | 'lax' = env.CROSS_SITE_COOKIES ? 'none' : 'lax';
  const secure = isProd || env.CROSS_SITE_COOKIES;
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure,
    sameSite,
    path: '/',
  });
}

export async function createSession(params: {
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  res: Response;
}): Promise<{ sessionId: string; csrfToken: string }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateRandomToken(24);
  const expiresAt = getSessionExpirationDate();

  const session = await prisma.session.create({
    data: {
      userId: params.userId,
      tokenHash,
      csrfToken,
      expiresAt,
      lastRotatedAt: new Date(),
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
    },
  });

  setSessionCookies(params.res, rawToken, csrfToken);
  return { sessionId: session.id, csrfToken };
}

export async function rotateSessionIfNeeded(params: {
  sessionId: string;
  lastRotatedAt: Date;
  csrfToken: string;
  res: Response;
  force?: boolean;
}): Promise<string> {
  const rotateMs = env.SESSION_ROTATE_MINUTES * 60 * 1000;
  const shouldRotate = params.force || Date.now() - params.lastRotatedAt.getTime() >= rotateMs;

  if (!shouldRotate) {
    return params.csrfToken;
  }

  const nextRawToken = generateRandomToken(32);
  const nextTokenHash = hashSessionToken(nextRawToken);
  const nextCsrfToken = generateRandomToken(24);
  const nextExpiresAt = getSessionExpirationDate();

  await prisma.session.update({
    where: { id: params.sessionId },
    data: {
      tokenHash: nextTokenHash,
      csrfToken: nextCsrfToken,
      lastRotatedAt: new Date(),
      expiresAt: nextExpiresAt,
    },
  });

  setSessionCookies(params.res, nextRawToken, nextCsrfToken);
  return nextCsrfToken;
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
