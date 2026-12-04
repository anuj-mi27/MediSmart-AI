import { AppointmentStatus, NotificationType, Prisma, ReminderStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/httpError.js';

export interface NotificationPreferencesDTO {
  appointmentNotifications: boolean;
  medicationReminders: boolean;
  reportNotifications: boolean;
  accountNotifications: boolean;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  reminderLeadMinutes: number;
  timezone: string;
}

const DEFAULT_PREFERENCES: NotificationPreferencesDTO = {
  appointmentNotifications: true,
  medicationReminders: true,
  reportNotifications: true,
  accountNotifications: true,
  inAppNotifications: true,
  emailNotifications: true,
  reminderLeadMinutes: 60,
  timezone: 'UTC',
};

function sanitizeTimezone(tz?: string | null): string {
  const candidate = (tz ?? 'UTC').trim() || 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

export function formatDateInTimezone(date: Date, timeZone: string): { dateStr: string; timeStr: string; display: string } {
  const safeTz = sanitizeTimezone(timeZone);
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const displayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return {
    dateStr: dateFormatter.format(date),
    timeStr: timeFormatter.format(date),
    display: `${displayFormatter.format(date)} (${safeTz})`,
  };
}

export async function getUserNotificationPreferences(userId: string): Promise<NotificationPreferencesDTO> {
  const [pref, user] = await Promise.all([
    prisma.notificationPreference.findUnique({ where: { userId } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        patientProfile: {
          select: { emailNotificationsEnabled: true, appointmentNotificationsEnabled: true },
        },
        doctorProfile: {
          select: {
            emailNotificationsEnabled: true,
            appointmentNotificationsEnabled: true,
            timezone: true,
          },
        },
      },
    }),
  ]);

  if (pref) {
    return {
      appointmentNotifications: pref.appointmentNotifications,
      medicationReminders: pref.medicationReminders,
      reportNotifications: pref.reportNotifications,
      accountNotifications: pref.accountNotifications,
      inAppNotifications: pref.inAppNotifications,
      emailNotifications: pref.emailNotifications,
      reminderLeadMinutes: pref.reminderLeadMinutes,
      timezone: sanitizeTimezone(pref.timezone),
    };
  }

  return {
    ...DEFAULT_PREFERENCES,
    appointmentNotifications:
      user?.patientProfile?.appointmentNotificationsEnabled ??
      user?.doctorProfile?.appointmentNotificationsEnabled ??
      true,
    emailNotifications:
      user?.patientProfile?.emailNotificationsEnabled ??
      user?.doctorProfile?.emailNotificationsEnabled ??
      true,
    timezone: sanitizeTimezone(user?.doctorProfile?.timezone ?? 'UTC'),
  };
}

export async function updateUserNotificationPreferences(
  userId: string,
  input: Partial<NotificationPreferencesDTO>
): Promise<NotificationPreferencesDTO> {
  const current = await getUserNotificationPreferences(userId);
  const next: NotificationPreferencesDTO = {
    appointmentNotifications: input.appointmentNotifications ?? current.appointmentNotifications,
    medicationReminders: input.medicationReminders ?? current.medicationReminders,
    reportNotifications: input.reportNotifications ?? current.reportNotifications,
    accountNotifications: input.accountNotifications ?? current.accountNotifications,
    inAppNotifications: input.inAppNotifications ?? current.inAppNotifications,
    emailNotifications: input.emailNotifications ?? current.emailNotifications,
    reminderLeadMinutes: input.reminderLeadMinutes ?? current.reminderLeadMinutes,
    timezone: sanitizeTimezone(input.timezone ?? current.timezone),
  };

  await prisma.$transaction(async (tx) => {
    await tx.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...next,
      },
      update: next,
    });

    await tx.patientProfile.updateMany({
      where: { userId },
      data: {
        emailNotificationsEnabled: next.emailNotifications,
        appointmentNotificationsEnabled: next.appointmentNotifications,
      },
    });

    await tx.doctorProfile.updateMany({
      where: { userId },
      data: {
        emailNotificationsEnabled: next.emailNotifications,
        appointmentNotificationsEnabled: next.appointmentNotifications,
      },
    });
  });

  return next;
}

function isTypeAllowedByPreference(type: NotificationType, pref: NotificationPreferencesDTO): boolean {
  if (!pref.inAppNotifications) {
    return false;
  }
  switch (type) {
    case NotificationType.APPOINTMENT:
      return pref.appointmentNotifications;
    case NotificationType.MEDICATION:
      return pref.medicationReminders;
    case NotificationType.REPORT:
      return pref.reportNotifications;
    case NotificationType.ACCOUNT:
    case NotificationType.VERIFICATION:
      return pref.accountNotifications;
    case NotificationType.GENERAL:
    default:
      return true;
  }
}

export async function createPatientNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Prisma.InputJsonValue;
  tx?: Prisma.TransactionClient;
}) {
  const pref = await getUserNotificationPreferences(params.userId);
  if (!isTypeAllowedByPreference(params.type, pref)) {
    return null;
  }

  const client = params.tx ?? prisma;
  return client.patientNotification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      actionUrl: params.actionUrl ?? null,
      metadata: params.metadata ?? undefined,
    },
  });
}

export async function createDoctorNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Prisma.InputJsonValue;
  tx?: Prisma.TransactionClient;
}) {
  const pref = await getUserNotificationPreferences(params.userId);
  if (!isTypeAllowedByPreference(params.type, pref)) {
    return null;
  }

  const client = params.tx ?? prisma;
  return client.doctorNotification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      actionUrl: params.actionUrl ?? null,
      metadata: params.metadata ?? undefined,
    },
  });
}

export async function deletePatientNotification(userId: string, notificationId: string) {
  const deleted = await prisma.patientNotification.deleteMany({
    where: { id: notificationId, userId },
  });
  if (deleted.count === 0) {
    throw new AppError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  return { message: 'Notification deleted.' };
}

export async function deleteDoctorNotification(userId: string, notificationId: string) {
  const deleted = await prisma.doctorNotification.deleteMany({
    where: { id: notificationId, userId },
  });
  if (deleted.count === 0) {
    throw new AppError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  return { message: 'Notification deleted.' };
}

export async function listMedicationReminderHistory(userId: string, reminderId?: string) {
  const logs = await prisma.reminderHistoryLog.findMany({
    where: {
      userId,
      ...(reminderId ? { reminderId } : {}),
    },
    include: {
      reminder: {
        select: {
          title: true,
          medicineName: true,
          dosage: true,
          scheduledTime: true,
        },
      },
    },
    orderBy: { triggeredAt: 'desc' },
    take: 50,
  });

  return logs.map((log) => ({
    id: log.id,
    reminderId: log.reminderId,
    title: log.reminder.title,
    medicineName: log.reminder.medicineName,
    dosage: log.reminder.dosage,
    scheduledTime: log.reminder.scheduledTime,
    scheduledFor: log.scheduledFor,
    status: log.status,
    notes: log.notes,
    triggeredAt: log.triggeredAt.toISOString(),
  }));
}

export async function logMedicationReminderStatus(params: {
  userId: string;
  reminderId: string;
  status: 'TAKEN' | 'SKIPPED';
  scheduledFor?: string;
  notes?: string;
}) {
  const reminder = await prisma.patientReminder.findFirst({
    where: { id: params.reminderId, userId: params.userId },
  });
  if (!reminder) {
    throw new AppError(404, 'Reminder not found.', 'REMINDER_NOT_FOUND');
  }

  const now = new Date();
  const { dateStr } = formatDateInTimezone(now, reminder.timezone || 'UTC');
  const scheduledFor = params.scheduledFor?.trim() || `${dateStr} ${reminder.scheduledTime}`;

  const log = await prisma.reminderHistoryLog.upsert({
    where: {
      reminderId_scheduledFor: {
        reminderId: reminder.id,
        scheduledFor,
      },
    },
    create: {
      reminderId: reminder.id,
      userId: params.userId,
      scheduledFor,
      status: params.status,
      notes: params.notes?.trim() || null,
      triggeredAt: now,
    },
    update: {
      status: params.status,
      notes: params.notes?.trim() || null,
      triggeredAt: now,
    },
  });

  await prisma.patientReminder.update({
    where: { id: reminder.id },
    data: { lastTriggeredAt: now },
  });

  return {
    id: log.id,
    reminderId: log.reminderId,
    scheduledFor: log.scheduledFor,
    status: log.status,
    notes: log.notes,
    triggeredAt: log.triggeredAt.toISOString(),
  };
}

export async function dispatchDueMedicationReminders(options?: { userId?: string; now?: Date }) {
  const now = options?.now ?? new Date();
  const activeReminders = await prisma.patientReminder.findMany({
    where: {
      ...(options?.userId ? { userId: options.userId } : {}),
      isMedication: true,
      status: ReminderStatus.ACTIVE,
    },
  });

  let dispatchedCount = 0;

  for (const reminder of activeReminders) {
    const { dateStr: todayStr, timeStr: nowTimeStr } = formatDateInTimezone(
      now,
      reminder.timezone || 'UTC'
    );
    const start = reminder.startDate || reminder.scheduledDate;
    const end = reminder.endDate;

    if (todayStr < start || (end && todayStr > end)) {
      continue;
    }

    if (reminder.frequency === 'ONCE' && todayStr !== reminder.scheduledDate) {
      continue;
    }

    if (nowTimeStr < reminder.scheduledTime) {
      continue;
    }

    const scheduledFor = `${todayStr} ${reminder.scheduledTime}`;
    const existingLog = await prisma.reminderHistoryLog.findUnique({
      where: {
        reminderId_scheduledFor: {
          reminderId: reminder.id,
          scheduledFor,
        },
      },
    });
    if (existingLog) {
      continue;
    }

    try {
      await prisma.reminderHistoryLog.create({
        data: {
          reminderId: reminder.id,
          userId: reminder.userId,
          scheduledFor,
          status: 'SENT',
          triggeredAt: now,
        },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        continue;
      }
      throw err;
    }

    await prisma.patientReminder.update({
      where: { id: reminder.id },
      data: { lastTriggeredAt: now },
    });

    const medLabel = reminder.medicineName || reminder.title;
    const dosageText = reminder.dosage ? ` (${reminder.dosage})` : '';
    await createPatientNotification({
      userId: reminder.userId,
      type: NotificationType.MEDICATION,
      title: `Medication Reminder: ${medLabel}`,
      message: `Scheduled dose${dosageText} at ${reminder.scheduledTime}. Please follow the instructions provided by your doctor or prescription.`,
      actionUrl: '/patient/reminders',
      metadata: {
        reminderId: reminder.id,
        scheduledFor,
      },
    });
    dispatchedCount += 1;
  }

  return { dispatchedCount };
}

export async function dispatchDueAppointmentReminders(options?: {
  userId?: string;
  now?: Date;
  intervalsMinutes?: number[];
}) {
  const now = options?.now ?? new Date();
  const maxLookaheadMs = 24 * 60 * 60 * 1000 + 5 * 60 * 1000;
  const horizon = new Date(now.getTime() + maxLookaheadMs);

  const upcomingAppointments = await prisma.appointment.findMany({
    where: {
      status: AppointmentStatus.UPCOMING,
      ...(options?.userId
        ? {
            OR: [{ patientId: options.userId }, { doctorId: options.userId }],
          }
        : {}),
      OR: [
        { startAt: { gte: now, lte: horizon } },
        { startAt: null, appointmentDate: { gte: now, lte: horizon } },
      ],
    },
    include: {
      patient: { select: { id: true, fullName: true } },
      doctor: { select: { id: true, fullName: true } },
    },
  });

  let dispatchedCount = 0;

  for (const appt of upcomingAppointments) {
    const scheduledStartAt = appt.startAt ?? appt.appointmentDate;
    const minutesUntilStart = Math.round((scheduledStartAt.getTime() - now.getTime()) / 60000);
    if (minutesUntilStart < 0) {
      continue;
    }

    const recipients: Array<{ userId: string; role: Role }> = [
      { userId: appt.patientId, role: Role.PATIENT },
    ];
    if (appt.doctorId) {
      recipients.push({ userId: appt.doctorId, role: Role.DOCTOR });
    }

    for (const recipient of recipients) {
      if (options?.userId && recipient.userId !== options.userId) {
        continue;
      }

      const pref = await getUserNotificationPreferences(recipient.userId);
      const intervals = options?.intervalsMinutes ?? [pref.reminderLeadMinutes || 60];

      for (const intervalMinutes of intervals) {
        if (minutesUntilStart > intervalMinutes) {
          continue;
        }

        const existing = await prisma.appointmentReminderLog.findUnique({
          where: {
            appointmentId_recipientRole_intervalMinutes_scheduledStartAt: {
              appointmentId: appt.id,
              recipientRole: recipient.role,
              intervalMinutes,
              scheduledStartAt,
            },
          },
        });
        if (existing) {
          continue;
        }

        try {
          await prisma.appointmentReminderLog.create({
            data: {
              appointmentId: appt.id,
              recipientUserId: recipient.userId,
              recipientRole: recipient.role,
              intervalMinutes,
              scheduledStartAt,
              sentAt: now,
            },
          });
        } catch (err) {
          if ((err as { code?: string }).code === 'P2002') {
            continue;
          }
          throw err;
        }

        const formatted = formatDateInTimezone(scheduledStartAt, pref.timezone);
        if (recipient.role === Role.PATIENT) {
          await createPatientNotification({
            userId: recipient.userId,
            type: NotificationType.APPOINTMENT,
            title: `Upcoming Appointment with ${appt.doctorName}`,
            message: `Your ${appt.consultationType} consultation (${appt.specialization}) starts at ${formatted.display}.`,
            actionUrl: '/patient/appointments',
            metadata: {
              appointmentId: appt.id,
              intervalMinutes,
            },
          });
        } else {
          await createDoctorNotification({
            userId: recipient.userId,
            type: NotificationType.APPOINTMENT,
            title: `Upcoming Consultation with ${appt.patient.fullName}`,
            message: `Your ${appt.consultationType} consultation starts at ${formatted.display}.`,
            actionUrl: '/doctor/appointments',
            metadata: {
              appointmentId: appt.id,
              intervalMinutes,
            },
          });
        }

        dispatchedCount += 1;
      }
    }
  }

  return { dispatchedCount };
}
