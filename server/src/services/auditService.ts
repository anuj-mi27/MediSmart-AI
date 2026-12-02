import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export interface AuditContext {
  userId?: string | null;
  targetUserId?: string | null;
  eventType?: 'AUTH' | 'VERIFICATION' | 'ACCOUNT' | 'ADMIN' | 'SECURITY';
  ipAddress?: string | null;
  userAgent?: string | null;
}

function inferEventType(action: string): string {
  if (action.startsWith('ADMIN_')) return 'ADMIN';
  if (action.includes('VERIFICATION') || action.includes('VERIFIED')) return 'VERIFICATION';
  if (action.includes('SUSPEND') || action.includes('REACTIVAT') || action.includes('DELETION')) {
    return 'ACCOUNT';
  }
  if (action.includes('PASSWORD') || action.includes('SESSION') || action.includes('BLOCKED')) {
    return 'SECURITY';
  }
  return 'AUTH';
}

export async function recordAuditLog(
  action: string,
  ctx: AuditContext,
  metadata?: Prisma.InputJsonValue
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: ctx.userId ?? null,
        targetUserId: ctx.targetUserId ?? null,
        action,
        eventType: ctx.eventType ?? inferEventType(action),
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ? ctx.userAgent.slice(0, 255) : null,
        metadata: metadata ?? undefined,
      },
    });
  } catch (err) {
    console.error('[audit] Failed to write audit log:', action, err instanceof Error ? err.message : err);
  }
}
