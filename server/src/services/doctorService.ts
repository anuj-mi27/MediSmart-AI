import { DoctorVerificationStatus, NotificationType } from '@prisma/client';
import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';
import { notifyAllAdmins } from './adminService.js';
import { recordAuditLog } from './auditService.js';
import { serializeAppointmentDetail } from './bookingService.js';
import { dispatchDueAppointmentReminders } from './notificationService.js';
import { rotateSessionIfNeeded } from './sessionService.js';

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

function computeDoctorProfileCompletion(profile: {
  profilePhotoUrl: string | null;
  biography: string | null;
  qualification: string;
  specialization: string;
  experience: number;
  clinicName: string | null;
  clinicAddress: string | null;
  consultationInfo: string | null;
}) {
  const checks: Array<{ label: string; done: boolean }> = [
    { label: 'Profile photo', done: Boolean(profile.profilePhotoUrl?.trim()) },
    { label: 'Professional biography', done: Boolean(profile.biography && profile.biography.trim().length >= 20) },
    { label: 'Qualification', done: Boolean(profile.qualification.trim()) },
    { label: 'Specialization', done: Boolean(profile.specialization.trim()) },
    { label: 'Years of experience', done: profile.experience >= 0 },
    { label: 'Clinic / Hospital name', done: Boolean(profile.clinicName?.trim()) },
    { label: 'Clinic address', done: Boolean(profile.clinicAddress?.trim()) },
    { label: 'Consultation information', done: Boolean(profile.consultationInfo?.trim()) },
  ];

  const completedItems = checks.filter((c) => c.done).map((c) => c.label);
  const missingItems = checks.filter((c) => !c.done).map((c) => c.label);
  const percentage = Math.round((completedItems.length / checks.length) * 100);

  return {
    percentage,
    completedCount: completedItems.length,
    totalCount: checks.length,
    completedItems,
    missingItems,
  };
}

function getVerificationMessage(status: DoctorVerificationStatus): string {
  switch (status) {
    case DoctorVerificationStatus.PENDING:
      return 'Your credentials are awaiting review.';
    case DoctorVerificationStatus.VERIFIED:
      return 'Your professional profile has been verified.';
    case DoctorVerificationStatus.REJECTED:
      return 'Your verification submission was declined. Review the notes below and resubmit updated credentials.';
    case DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO:
      return 'Additional information was requested before completing credential verification.';
  }
}

async function ensureInitialDoctorNotification(
  userId: string,
  verificationStatus: DoctorVerificationStatus
) {
  const count = await prisma.doctorNotification.count({ where: { userId } });
  if (count > 0) return;

  await prisma.doctorNotification.create({
    data: {
      userId,
      type: NotificationType.VERIFICATION,
      title: 'Credential verification status',
      message: getVerificationMessage(verificationStatus),
    },
  });
}

export async function getDoctorProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { doctorProfile: true },
  });

  if (!user || !user.doctorProfile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const dp = user.doctorProfile;
  const profileCompletion = computeDoctorProfileCompletion(dp);

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    accountStatus: user.accountStatus,
    profilePhotoUrl: dp.profilePhotoUrl ?? '',
    specialization: dp.specialization,
    qualification: dp.qualification,
    medicalRegistrationNumber: dp.medicalRegistrationNumber,
    experience: dp.experience,
    clinicName: dp.clinicName ?? '',
    clinicAddress: dp.clinicAddress ?? '',
    biography: dp.biography ?? '',
    consultationInfo: dp.consultationInfo ?? '',
    verificationStatus: dp.verificationStatus,
    verificationMessage: getVerificationMessage(dp.verificationStatus),
    verificationNotes: dp.verificationNotes ?? null,
    resubmittedAt: dp.resubmittedAt?.toISOString() ?? null,
    emailNotificationsEnabled: dp.emailNotificationsEnabled,
    appointmentNotificationsEnabled: dp.appointmentNotificationsEnabled,
    deletionRequestedAt: dp.deletionRequestedAt?.toISOString() ?? null,
    submittedAt: dp.createdAt.toISOString(),
    updatedAt: dp.updatedAt.toISOString(),
    profileCompletion,
  };
}

export async function updateDoctorProfile(
  userId: string,
  input: {
    fullName?: string;
    profilePhotoUrl?: string | null;
    specialization?: string;
    qualification?: string;
    medicalRegistrationNumber?: string;
    experience?: number;
    clinicName?: string | null;
    clinicAddress?: string | null;
    biography?: string | null;
    consultationInfo?: string | null;
  },
  req: Request
) {
  const ctx = getRequestContext(req);
  const existing = await prisma.doctorProfile.findUnique({ where: { userId } });
  if (!existing) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  // Prevent arbitrary changes to verified registration credentials without admin review
  if (existing.verificationStatus === DoctorVerificationStatus.VERIFIED) {
    const regChanged =
      input.medicalRegistrationNumber !== undefined &&
      input.medicalRegistrationNumber.trim().toUpperCase() !==
        existing.medicalRegistrationNumber.toUpperCase();
    const specChanged =
      input.specialization !== undefined &&
      input.specialization.trim() !== existing.specialization;
    const qualChanged =
      input.qualification !== undefined &&
      input.qualification.trim() !== existing.qualification;

    if (regChanged || specChanged || qualChanged) {
      await recordAuditLog('DOCTOR_VERIFIED_CREDENTIAL_EDIT_BLOCKED', { ...ctx, userId });
      throw new AppError(
        403,
        'Verified registration credentials (license number, specialization, qualification) cannot be changed arbitrarily without administrator review.',
        'CREDENTIAL_CHANGE_REQUIRES_REVIEW'
      );
    }
  }

  if (
    input.medicalRegistrationNumber !== undefined &&
    input.medicalRegistrationNumber.trim().toUpperCase() !== existing.medicalRegistrationNumber
  ) {
    const duplicate = await prisma.doctorProfile.findFirst({
      where: {
        medicalRegistrationNumber: input.medicalRegistrationNumber.trim().toUpperCase(),
        userId: { not: userId },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(
        409,
        'Unable to update medical registration number with the provided value.',
        'REGISTRATION_NUMBER_UNAVAILABLE'
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    if (input.fullName !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: { fullName: input.fullName.trim() },
      });
    }

    await tx.doctorProfile.update({
      where: { userId },
      data: {
        ...(input.profilePhotoUrl !== undefined
          ? { profilePhotoUrl: input.profilePhotoUrl ? input.profilePhotoUrl.trim() : null }
          : {}),
        ...(input.specialization !== undefined &&
        existing.verificationStatus !== DoctorVerificationStatus.VERIFIED
          ? { specialization: input.specialization.trim() }
          : {}),
        ...(input.qualification !== undefined &&
        existing.verificationStatus !== DoctorVerificationStatus.VERIFIED
          ? { qualification: input.qualification.trim() }
          : {}),
        ...(input.medicalRegistrationNumber !== undefined &&
        existing.verificationStatus !== DoctorVerificationStatus.VERIFIED
          ? {
              medicalRegistrationNumber: input.medicalRegistrationNumber.trim().toUpperCase(),
            }
          : {}),
        ...(input.experience !== undefined ? { experience: input.experience } : {}),
        ...(input.clinicName !== undefined
          ? { clinicName: input.clinicName ? input.clinicName.trim() : null }
          : {}),
        ...(input.clinicAddress !== undefined
          ? { clinicAddress: input.clinicAddress ? input.clinicAddress.trim() : null }
          : {}),
        ...(input.biography !== undefined
          ? { biography: input.biography ? input.biography.trim() : null }
          : {}),
        ...(input.consultationInfo !== undefined
          ? { consultationInfo: input.consultationInfo ? input.consultationInfo.trim() : null }
          : {}),
      },
    });
  });

  await recordAuditLog('DOCTOR_PROFILE_UPDATED', { ...ctx, userId });
  return getDoctorProfile(userId);
}

export async function getDoctorVerificationStatus(userId: string) {
  const profile = await getDoctorProfile(userId);
  return {
    verificationStatus: profile.verificationStatus,
    statusMessage: profile.verificationMessage,
    verificationNotes: profile.verificationNotes,
    submittedAt: profile.submittedAt,
    resubmittedAt: profile.resubmittedAt,
    credentials: {
      specialization: profile.specialization,
      qualification: profile.qualification,
      medicalRegistrationNumber: profile.medicalRegistrationNumber,
      experience: profile.experience,
      clinicName: profile.clinicName,
    },
    canResubmit:
      profile.verificationStatus === DoctorVerificationStatus.REJECTED ||
      profile.verificationStatus === DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO,
  };
}

export async function resubmitDoctorVerification(
  userId: string,
  input: {
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName?: string | null;
    additionalDetails: string;
  },
  req: Request
) {
  const ctx = getRequestContext(req);
  const existing = await prisma.doctorProfile.findUnique({ where: { userId } });

  if (!existing) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  if (
    existing.verificationStatus !== DoctorVerificationStatus.REJECTED &&
    existing.verificationStatus !== DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO
  ) {
    throw new AppError(
      400,
      'Resubmission is only available when verification is rejected or additional information is requested.',
      'RESUBMISSION_NOT_ALLOWED'
    );
  }

  const nextReg = input.medicalRegistrationNumber.trim().toUpperCase();
  if (nextReg !== existing.medicalRegistrationNumber) {
    const duplicate = await prisma.doctorProfile.findFirst({
      where: { medicalRegistrationNumber: nextReg, userId: { not: userId } },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(
        409,
        'Unable to use the provided medical registration number.',
        'REGISTRATION_NUMBER_UNAVAILABLE'
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.doctorProfile.update({
      where: { userId },
      data: {
        specialization: input.specialization.trim(),
        qualification: input.qualification.trim(),
        medicalRegistrationNumber: nextReg,
        experience: input.experience,
        clinicName: input.clinicName ? input.clinicName.trim() : null,
        verificationStatus: DoctorVerificationStatus.PENDING,
        resubmissionNotes: input.additionalDetails.trim(),
        resubmittedAt: new Date(),
      },
    });

    await tx.doctorNotification.create({
      data: {
        userId,
        type: NotificationType.VERIFICATION,
        title: 'Verification resubmission received',
        message:
          'Your updated credentials have been queued for administrator review in Phase 5.',
      },
    });
  });

  await recordAuditLog(
    'DOCTOR_VERIFICATION_RESUBMITTED',
    { ...ctx, userId },
    { hasAdditionalDetails: Boolean(input.additionalDetails) }
  );
  await notifyAllAdmins({
    type: NotificationType.VERIFICATION,
    title: 'Doctor verification resubmitted',
    message: `Clinician (${nextReg}) submitted updated credentials for administrator review.`,
    relatedUserId: userId,
  });

  return getDoctorVerificationStatus(userId);
}

export async function getDoctorNotifications(userId: string) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId },
    select: { verificationStatus: true },
  });

  if (profile) {
    await ensureInitialDoctorNotification(userId, profile.verificationStatus);
  }

  await Promise.allSettled([dispatchDueAppointmentReminders({ userId })]);

  const notifications = await prisma.doctorNotification.findMany({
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

export async function updateDoctorNotifications(
  userId: string,
  input: { id?: string; markAll?: boolean }
) {
  if (input.markAll) {
    await prisma.doctorNotification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { message: 'All notifications marked as read.' };
  }

  if (input.id) {
    const updated = await prisma.doctorNotification.updateMany({
      where: { id: input.id, userId },
      data: { isRead: true },
    });
    if (updated.count === 0) {
      throw new AppError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
    }
    return { message: 'Notification marked as read.' };
  }

  throw new AppError(400, 'Invalid notification update request.', 'VALIDATION_ERROR');
}

export async function getDoctorAppointments(userId: string) {
  const appointments = await prisma.appointment.findMany({
    where: { doctorId: userId },
    include: {
      patient: {
        select: {
          id: true,
          fullName: true,
        },
      },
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

export async function getDoctorAuthorizedPatients(userId: string) {
  // Only expose patients with an authorized clinical relationship (appointment, consultation, or active permission scoped to this doctorId)
  const now = new Date();
  const [appointments, activePermissions] = await Promise.all([
    prisma.appointment.findMany({
      where: { doctorId: userId },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            patientProfile: {
              select: {
                gender: true,
                dateOfBirth: true,
              },
            },
          },
        },
      },
      orderBy: { appointmentDate: 'desc' },
    }),
    prisma.recordAccessPermission.findMany({
      where: {
        doctorId: userId,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            patientProfile: {
              select: {
                gender: true,
                dateOfBirth: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const patientMap = new Map<
    string,
    {
      patientId: string;
      fullName: string;
      gender: string | null;
      lastAppointmentDate: string;
      appointmentCount: number;
      hasSharedConsent: boolean;
    }
  >();

  for (const apt of appointments) {
    const existing = patientMap.get(apt.patientId);
    if (!existing) {
      patientMap.set(apt.patientId, {
        patientId: apt.patient.id,
        fullName: apt.patient.fullName,
        gender: apt.patient.patientProfile?.gender ?? null,
        lastAppointmentDate: apt.appointmentDate.toISOString(),
        appointmentCount: 1,
        hasSharedConsent: false,
      });
    } else {
      existing.appointmentCount += 1;
    }
  }

  for (const perm of activePermissions) {
    const existing = patientMap.get(perm.patientId);
    if (!existing) {
      patientMap.set(perm.patientId, {
        patientId: perm.patient.id,
        fullName: perm.patient.fullName,
        gender: perm.patient.patientProfile?.gender ?? null,
        lastAppointmentDate: perm.grantedAt.toISOString(),
        appointmentCount: 0,
        hasSharedConsent: true,
      });
    } else {
      existing.hasSharedConsent = true;
    }
  }

  return Array.from(patientMap.values());
}

export async function getDoctorConsultations(userId: string) {
  const notes = await prisma.consultationNote.findMany({
    where: { doctorId: userId },
    include: {
      patient: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return notes.map((note) => ({
    id: note.id,
    patientId: note.patientId,
    patientName: note.patient.fullName,
    appointmentId: note.appointmentId,
    subjectiveNotes: note.subjectiveNotes,
    assessment: note.assessment,
    followUpNotes: note.followUpNotes,
    status: note.status,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  }));
}

export async function getDoctorDashboard(userId: string) {
  const [profile, notifications] = await Promise.all([
    getDoctorProfile(userId),
    getDoctorNotifications(userId),
  ]);

  const isVerified = profile.verificationStatus === DoctorVerificationStatus.VERIFIED;

  // Unverified doctors never receive patient or appointment clinical counts
  let todayAppointmentsCount = 0;
  let upcomingAppointmentsCount = 0;
  let authorizedPatientCount = 0;
  let upcomingAppointments: Awaited<ReturnType<typeof getDoctorAppointments>> = [];

  if (isVerified) {
    const allAppointments = await getDoctorAppointments(userId);
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const upcoming = allAppointments.filter((a) => a.status === 'UPCOMING');
    todayAppointmentsCount = upcoming.filter(
      (a) => a.appointmentDate.slice(0, 10) === todayPrefix
    ).length;
    upcomingAppointmentsCount = upcoming.length;
    upcomingAppointments = upcoming.slice(0, 3);
    authorizedPatientCount = new Set(allAppointments.map((a) => a.patientId)).size;
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return {
    profile,
    summary: {
      todayAppointmentsCount,
      upcomingAppointmentsCount,
      authorizedPatientCount,
      profileCompletionPercentage: profile.profileCompletion.percentage,
      unreadNotificationsCount,
    },
    upcomingAppointments,
    notifications: notifications.slice(0, 5),
  };
}

export async function getDoctorSettings(userId: string, currentSessionId: string) {
  const [profile, sessions] = await Promise.all([
    getDoctorProfile(userId),
    prisma.session.findMany({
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
    }),
  ]);

  return {
    account: {
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone,
      role: profile.role,
      accountStatus: profile.accountStatus,
      verificationStatus: profile.verificationStatus,
      deletionRequestedAt: profile.deletionRequestedAt,
    },
    preferences: {
      emailNotificationsEnabled: profile.emailNotificationsEnabled,
      appointmentNotificationsEnabled: profile.appointmentNotificationsEnabled,
    },
    sessions: sessions.map((s) => ({
      id: s.id,
      isCurrent: s.id === currentSessionId,
      ipAddress: s.ipAddress ?? 'Unknown',
      userAgent: s.userAgent ?? 'Browser Session',
      createdAt: s.createdAt.toISOString(),
      lastActiveAt: s.updatedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    })),
  };
}

export async function updateDoctorSettings(
  userId: string,
  input: {
    emailNotificationsEnabled?: boolean;
    appointmentNotificationsEnabled?: boolean;
  },
  req: Request
) {
  await prisma.doctorProfile.update({
    where: { userId },
    data: {
      ...(input.emailNotificationsEnabled !== undefined
        ? { emailNotificationsEnabled: input.emailNotificationsEnabled }
        : {}),
      ...(input.appointmentNotificationsEnabled !== undefined
        ? { appointmentNotificationsEnabled: input.appointmentNotificationsEnabled }
        : {}),
    },
  });

  await recordAuditLog('DOCTOR_SETTINGS_UPDATED', { ...getRequestContext(req), userId });
  return {
    message: 'Notification preferences updated.',
  };
}

export async function revokeOtherDoctorSession(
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

  await recordAuditLog('DOCTOR_SESSION_REVOKED', { ...getRequestContext(req), userId });
  return { message: 'Session revoked.' };
}

export async function changeDoctorPassword(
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
    await recordAuditLog('DOCTOR_PASSWORD_CHANGE_FAILED', { ...ctx, userId });
    throw new AppError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newHash },
  });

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

    await recordAuditLog('DOCTOR_PASSWORD_CHANGED', { ...ctx, userId });
    return { message: 'Password updated successfully.', csrfToken };
  }

  await recordAuditLog('DOCTOR_PASSWORD_CHANGED', { ...ctx, userId });
  return { message: 'Password updated successfully.' };
}

export async function submitDoctorDeletionRequest(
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
  await prisma.doctorProfile.update({
    where: { userId },
    data: { deletionRequestedAt: requestedAt },
  });

  await recordAuditLog(
    'DOCTOR_ACCOUNT_DELETION_REQUESTED',
    { ...ctx, userId },
    { hasReason: Boolean(input.reason?.trim()) }
  );

  return {
    deletionRequestedAt: requestedAt.toISOString(),
    message:
      'Your clinician account deletion request has been logged for administrator and compliance review.',
  };
}
