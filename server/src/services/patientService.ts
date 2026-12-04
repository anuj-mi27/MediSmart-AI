import { NotificationType, ReminderStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';
import { recordAuditLog } from './auditService.js';
import { serializeAppointmentDetail } from './bookingService.js';
import {
  dispatchDueAppointmentReminders,
  dispatchDueMedicationReminders,
} from './notificationService.js';
import { rotateSessionIfNeeded } from './sessionService.js';

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

function computeProfileCompletion(params: {
  fullName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  dateOfBirth: Date | null;
  gender: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
}): { percentage: number; completedFields: number; totalFields: number } {
  const checks = [
    Boolean(params.fullName),
    params.emailVerified,
    params.phoneVerified,
    Boolean(params.dateOfBirth),
    Boolean(params.gender),
    Boolean(params.address),
    Boolean(params.emergencyContactName && params.emergencyContactPhone),
  ];

  const completedFields = checks.filter(Boolean).length;
  const totalFields = checks.length;
  const percentage = Math.round((completedFields / totalFields) * 100);

  return { percentage, completedFields, totalFields };
}

async function ensureInitialAccountNotification(userId: string, emailVerified: boolean, phoneVerified: boolean) {
  const count = await prisma.patientNotification.count({ where: { userId } });
  if (count > 0) return;

  if (emailVerified && phoneVerified) {
    await prisma.patientNotification.create({
      data: {
        userId,
        type: NotificationType.VERIFICATION,
        title: 'Account verification complete',
        message:
          'Your email address and phone number are verified. Your patient workspace is active.',
      },
    });
  }
}

export async function getPatientProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { patientProfile: true },
  });

  if (!user) {
    throw new AppError(404, 'Patient account not found.', 'NOT_FOUND');
  }

  const profile = user.patientProfile;
  const completion = computeProfileCompletion({
    fullName: user.fullName,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    dateOfBirth: profile?.dateOfBirth ?? null,
    gender: profile?.gender ?? null,
    address: profile?.address ?? null,
    emergencyContactName: profile?.emergencyContactName ?? null,
    emergencyContactPhone: profile?.emergencyContactPhone ?? null,
  });

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    accountStatus: user.accountStatus,
    dateOfBirth: profile?.dateOfBirth ? profile.dateOfBirth.toISOString().slice(0, 10) : '',
    gender: profile?.gender ?? '',
    address: profile?.address ?? '',
    emergencyContactName: profile?.emergencyContactName ?? '',
    emergencyContactPhone: profile?.emergencyContactPhone ?? '',
    emailNotificationsEnabled: profile?.emailNotificationsEnabled ?? true,
    appointmentNotificationsEnabled: profile?.appointmentNotificationsEnabled ?? true,
    deletionRequestedAt: profile?.deletionRequestedAt?.toISOString() ?? null,
    profileCompletion: completion,
    createdAt: user.createdAt.toISOString(),
    updatedAt: (profile?.updatedAt ?? user.updatedAt).toISOString(),
  };
}

export async function updatePatientProfile(
  userId: string,
  input: {
    fullName?: string;
    dateOfBirth?: string | null;
    gender?: string | null;
    address?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    emailNotificationsEnabled?: boolean;
    appointmentNotificationsEnabled?: boolean;
  },
  req: Request
) {
  const ctx = getRequestContext(req);

  await prisma.$transaction(async (tx) => {
    if (input.fullName !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: { fullName: input.fullName.trim() },
      });
    }

    const profileData: {
      dateOfBirth?: Date | null;
      gender?: string | null;
      address?: string | null;
      emergencyContactName?: string | null;
      emergencyContactPhone?: string | null;
      emailNotificationsEnabled?: boolean;
      appointmentNotificationsEnabled?: boolean;
    } = {};

    if (input.dateOfBirth !== undefined) {
      profileData.dateOfBirth = input.dateOfBirth ? new Date(`${input.dateOfBirth}T00:00:00.000Z`) : null;
    }
    if (input.gender !== undefined) {
      profileData.gender = input.gender ? input.gender.trim() : null;
    }
    if (input.address !== undefined) {
      profileData.address = input.address ? input.address.trim() : null;
    }
    if (input.emergencyContactName !== undefined) {
      profileData.emergencyContactName = input.emergencyContactName
        ? input.emergencyContactName.trim()
        : null;
    }
    if (input.emergencyContactPhone !== undefined) {
      profileData.emergencyContactPhone = input.emergencyContactPhone
        ? input.emergencyContactPhone.trim()
        : null;
    }
    if (input.emailNotificationsEnabled !== undefined) {
      profileData.emailNotificationsEnabled = input.emailNotificationsEnabled;
    }
    if (input.appointmentNotificationsEnabled !== undefined) {
      profileData.appointmentNotificationsEnabled = input.appointmentNotificationsEnabled;
    }

    await tx.patientProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...profileData,
      },
      update: profileData,
    });
  });

  await recordAuditLog('PATIENT_PROFILE_UPDATED', { ...ctx, userId });

  return getPatientProfile(userId);
}

export async function getPatientAppointments(userId: string) {
  const appointments = await prisma.appointment.findMany({
    where: { patientId: userId },
    include: {
      patient: { select: { id: true, fullName: true } },
      doctor: {
        select: {
          id: true,
          fullName: true,
          doctorProfile: {
            select: { clinicName: true, clinicAddress: true, timezone: true },
          },
        },
      },
    },
    orderBy: { appointmentDate: 'asc' },
  });

  return appointments.map((apt) => serializeAppointmentDetail(apt));
}

export async function getPatientRecords(userId: string) {
  const records = await prisma.medicalRecord.findMany({
    where: { patientId: userId, deletedAt: null },
    orderBy: { uploadedAt: 'desc' },
  });

  return records.map((rec) => ({
    id: rec.id,
    title: rec.title,
    category: rec.category,
    fileType: rec.fileType,
    fileSize: rec.fileSize,
    uploadedAt: rec.uploadedAt.toISOString(),
    summary: rec.description ?? rec.summary,
  }));
}

export async function getPatientReminders(userId: string) {
  const reminders = await prisma.patientReminder.findMany({
    where: { userId },
    include: {
      _count: {
        select: { history: true },
      },
    },
    orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
  });

  return reminders.map((rem) => ({
    id: rem.id,
    title: rem.title,
    notes: rem.notes,
    scheduledDate: rem.scheduledDate,
    scheduledTime: rem.scheduledTime,
    isMedication: rem.isMedication,
    medicineName: rem.medicineName,
    dosage: rem.dosage,
    frequency: rem.frequency,
    startDate: rem.startDate,
    endDate: rem.endDate,
    timezone: rem.timezone,
    lastTriggeredAt: rem.lastTriggeredAt?.toISOString() ?? null,
    historyCount: rem._count.history,
    status: rem.status,
    createdAt: rem.createdAt.toISOString(),
  }));
}

export async function createPatientReminder(
  userId: string,
  input: {
    title: string;
    notes?: string;
    scheduledDate: string;
    scheduledTime: string;
    isMedication?: boolean;
    medicineName?: string;
    dosage?: string;
    frequency?: string;
    startDate?: string;
    endDate?: string;
    timezone?: string;
  },
  req: Request
) {
  const isMedication = Boolean(input.isMedication || input.medicineName?.trim());
  const created = await prisma.patientReminder.create({
    data: {
      userId,
      title: input.title.trim(),
      notes: input.notes?.trim() || null,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      isMedication,
      medicineName: input.medicineName?.trim() || (isMedication ? input.title.trim() : null),
      dosage: input.dosage?.trim() || null,
      frequency: input.frequency || (isMedication ? 'DAILY' : 'ONCE'),
      startDate: input.startDate?.trim() || input.scheduledDate,
      endDate: input.endDate?.trim() || null,
      timezone: input.timezone?.trim() || 'UTC',
      status: ReminderStatus.ACTIVE,
    },
  });

  await recordAuditLog('PATIENT_REMINDER_CREATED', { ...getRequestContext(req), userId });

  return {
    id: created.id,
    title: created.title,
    notes: created.notes,
    scheduledDate: created.scheduledDate,
    scheduledTime: created.scheduledTime,
    isMedication: created.isMedication,
    medicineName: created.medicineName,
    dosage: created.dosage,
    frequency: created.frequency,
    startDate: created.startDate,
    endDate: created.endDate,
    timezone: created.timezone,
    lastTriggeredAt: created.lastTriggeredAt?.toISOString() ?? null,
    historyCount: 0,
    status: created.status,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updatePatientReminder(
  userId: string,
  reminderId: string,
  input: {
    title?: string;
    notes?: string | null;
    scheduledDate?: string;
    scheduledTime?: string;
    status?: ReminderStatus;
    isMedication?: boolean;
    medicineName?: string | null;
    dosage?: string | null;
    frequency?: string;
    startDate?: string | null;
    endDate?: string | null;
    timezone?: string;
  },
  req: Request
) {
  const existing = await prisma.patientReminder.findFirst({
    where: { id: reminderId, userId },
  });

  if (!existing) {
    throw new AppError(404, 'Reminder not found.', 'REMINDER_NOT_FOUND');
  }

  const updated = await prisma.patientReminder.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.notes !== undefined ? { notes: input.notes ? input.notes.trim() : null } : {}),
      ...(input.scheduledDate !== undefined ? { scheduledDate: input.scheduledDate } : {}),
      ...(input.scheduledTime !== undefined ? { scheduledTime: input.scheduledTime } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.isMedication !== undefined ? { isMedication: input.isMedication } : {}),
      ...(input.medicineName !== undefined
        ? { medicineName: input.medicineName ? input.medicineName.trim() : null }
        : {}),
      ...(input.dosage !== undefined ? { dosage: input.dosage ? input.dosage.trim() : null } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(input.startDate !== undefined
        ? { startDate: input.startDate ? input.startDate.trim() : null }
        : {}),
      ...(input.endDate !== undefined
        ? { endDate: input.endDate ? input.endDate.trim() : null }
        : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone.trim() || 'UTC' } : {}),
    },
    include: {
      _count: {
        select: { history: true },
      },
    },
  });

  await recordAuditLog('PATIENT_REMINDER_UPDATED', { ...getRequestContext(req), userId });

  return {
    id: updated.id,
    title: updated.title,
    notes: updated.notes,
    scheduledDate: updated.scheduledDate,
    scheduledTime: updated.scheduledTime,
    isMedication: updated.isMedication,
    medicineName: updated.medicineName,
    dosage: updated.dosage,
    frequency: updated.frequency,
    startDate: updated.startDate,
    endDate: updated.endDate,
    timezone: updated.timezone,
    lastTriggeredAt: updated.lastTriggeredAt?.toISOString() ?? null,
    historyCount: updated._count.history,
    status: updated.status,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deletePatientReminder(userId: string, reminderId: string, req: Request) {
  const deleted = await prisma.patientReminder.deleteMany({
    where: { id: reminderId, userId },
  });

  if (deleted.count === 0) {
    throw new AppError(404, 'Reminder not found.', 'REMINDER_NOT_FOUND');
  }

  await recordAuditLog('PATIENT_REMINDER_DELETED', { ...getRequestContext(req), userId });
  return { message: 'Reminder removed.' };
}

export async function getPatientNotifications(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { emailVerified: true, phoneVerified: true },
  });

  if (user) {
    await ensureInitialAccountNotification(userId, user.emailVerified, user.phoneVerified);
  }

  await Promise.allSettled([
    dispatchDueAppointmentReminders({ userId }),
    dispatchDueMedicationReminders({ userId }),
  ]);

  const notifications = await prisma.patientNotification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return notifications.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    actionUrl: n.actionUrl,
    metadata: n.metadata,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));
}

export async function markNotificationAsRead(userId: string, notificationId: string) {
  const updated = await prisma.patientNotification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });

  if (updated.count === 0) {
    throw new AppError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }

  return { message: 'Notification marked as read.' };
}

export async function markAllNotificationsAsRead(userId: string) {
  await prisma.patientNotification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  return { message: 'All notifications marked as read.' };
}

export async function getPatientDashboard(userId: string) {
  const [profile, appointments, records, reminders, notifications] = await Promise.all([
    getPatientProfile(userId),
    getPatientAppointments(userId),
    getPatientRecords(userId),
    getPatientReminders(userId),
    getPatientNotifications(userId),
  ]);

  const upcomingAppointments = appointments.filter((a) => a.status === 'UPCOMING');
  const activeReminders = reminders.filter((r) => r.status === 'ACTIVE');
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  return {
    profile,
    summary: {
      upcomingAppointmentsCount: upcomingAppointments.length,
      medicalRecordsCount: records.length,
      activeRemindersCount: activeReminders.length,
      profileCompletionPercentage: profile.profileCompletion.percentage,
      unreadNotificationsCount: unreadNotifications,
    },
    upcomingAppointments: upcomingAppointments.slice(0, 3),
    recentRecords: records.slice(0, 4),
    upcomingReminders: activeReminders.slice(0, 4),
    notifications: notifications.slice(0, 6),
  };
}

export async function getPatientActiveSessions(userId: string, currentSessionId: string) {
  const sessions = await prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    isCurrent: s.id === currentSessionId,
    ipAddress: s.ipAddress ?? 'Unknown',
    userAgent: s.userAgent ?? 'Browser Session',
    createdAt: s.createdAt.toISOString(),
    lastActiveAt: s.updatedAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
  }));
}

export async function revokeOtherPatientSession(
  userId: string,
  targetSessionId: string,
  currentSessionId: string,
  req: Request
) {
  if (targetSessionId === currentSessionId) {
    throw new AppError(400, 'Use logout to end your current session.', 'CANNOT_REVOKE_CURRENT');
  }

  const updated = await prisma.session.updateMany({
    where: { id: targetSessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  if (updated.count === 0) {
    throw new AppError(404, 'Session not found.', 'SESSION_NOT_FOUND');
  }

  await recordAuditLog('PATIENT_SESSION_REVOKED', { ...getRequestContext(req), userId });
  return { message: 'Session revoked.' };
}

export async function changePatientPassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
  req: Request,
  res: Response
) {
  const ctx = getRequestContext(req);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'Account not found.', 'NOT_FOUND');
  }

  if (!user.passwordHash) {
    throw new AppError(
      400,
      'Password management for this account is handled through Supabase Auth.',
      'SUPABASE_MANAGED_PASSWORD'
    );
  }

  const matches = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!matches) {
    await recordAuditLog('PATIENT_PASSWORD_CHANGE_FAILED', { ...ctx, userId });
    throw new AppError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newHash },
  });

  // Revoke all other sessions and rotate current session
  if (req.authSession) {
    await prisma.session.updateMany({
      where: { userId, id: { not: req.authSession.id }, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const csrfToken = await rotateSessionIfNeeded({
      sessionId: req.authSession.id,
      lastRotatedAt: req.authSession.lastRotatedAt,
      csrfToken: req.authSession.csrfToken,
      res,
      force: true,
    });

    await recordAuditLog('PATIENT_PASSWORD_CHANGED', { ...ctx, userId });
    return { message: 'Password updated successfully.', csrfToken };
  }

  await recordAuditLog('PATIENT_PASSWORD_CHANGED', { ...ctx, userId });
  return { message: 'Password updated successfully.' };
}

export async function submitAccountDeletionRequest(
  userId: string,
  input: { currentPassword: string; reason?: string },
  req: Request
) {
  const ctx = getRequestContext(req);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'Account not found.', 'NOT_FOUND');
  }

  if (!user.passwordHash) {
    throw new AppError(
      400,
      'Password management for this account is handled through Supabase Auth.',
      'SUPABASE_MANAGED_PASSWORD'
    );
  }

  if (user.passwordHash) {
    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AppError(400, 'Password confirmation failed.', 'INVALID_CURRENT_PASSWORD');
    }
  }

  const requestedAt = new Date();
  await prisma.patientProfile.upsert({
    where: { userId },
    create: { userId, deletionRequestedAt: requestedAt },
    update: { deletionRequestedAt: requestedAt },
  });

  await recordAuditLog(
    'PATIENT_ACCOUNT_DELETION_REQUESTED',
    { ...ctx, userId },
    { hasReason: Boolean(input.reason?.trim()) }
  );

  return {
    deletionRequestedAt: requestedAt.toISOString(),
    message:
      'Your account deletion request has been logged for compliance review. Your account remains protected until identity and clinical record retention checks complete.',
  };
}
