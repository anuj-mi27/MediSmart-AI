import {
  AccountStatus,
  DoctorVerificationStatus,
  NotificationType,
  Role,
  type Prisma,
} from '@prisma/client';
import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';
import { recordAuditLog } from './auditService.js';
import { revokeAllUserSessions, rotateSessionIfNeeded } from './sessionService.js';

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

function sanitizeAuditMetadata(metadata: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return null;
  }
  const forbiddenKeys = new Set([
    'password',
    'passwordHash',
    'token',
    'tokenHash',
    'otp',
    'otpHash',
    'csrfToken',
    'secret',
  ]);
  const safe: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(metadata)) {
    if (!forbiddenKeys.has(key)) {
      safe[key] = val;
    }
  }
  return safe;
}

export async function notifyAllAdmins(params: {
  type: NotificationType;
  title: string;
  message: string;
  relatedUserId?: string;
}) {
  try {
    const admins = await prisma.user.findMany({
      where: { role: Role.ADMIN, accountStatus: AccountStatus.ACTIVE },
      select: { id: true },
    });
    if (admins.length === 0) return;

    await prisma.adminNotification.createMany({
      data: admins.map((a) => ({
        userId: a.id,
        type: params.type,
        title: params.title,
        message: params.message,
        relatedUserId: params.relatedUserId ?? null,
      })),
    });
  } catch (err) {
    console.error('[admin-notify] Failed:', err instanceof Error ? err.message : err);
  }
}

export async function getAdminDashboard(adminUserId: string) {
  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctorVerifications,
    totalAppointments,
    pendingQueue,
    recentLogs,
    unreadNotificationsCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: Role.PATIENT } }),
    prisma.user.count({ where: { role: Role.DOCTOR } }),
    prisma.doctorProfile.count({ where: { verificationStatus: DoctorVerificationStatus.VERIFIED } }),
    prisma.doctorProfile.count({
      where: {
        verificationStatus: {
          in: [DoctorVerificationStatus.PENDING, DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO],
        },
      },
    }),
    prisma.appointment.count(),
    prisma.doctorProfile.findMany({
      where: {
        verificationStatus: {
          in: [DoctorVerificationStatus.PENDING, DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO],
        },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 5,
    }),
    prisma.auditLog.findMany({
      include: {
        user: { select: { id: true, fullName: true, role: true } },
        targetUser: { select: { id: true, fullName: true, role: true } },
      },
      orderBy: { timestamp: 'desc' },
      take: 6,
    }),
    prisma.adminNotification.count({
      where: { userId: adminUserId, isRead: false },
    }),
  ]);

  return {
    stats: {
      totalUsers,
      totalPatients,
      totalDoctors,
      verifiedDoctors,
      pendingDoctorVerifications,
      totalAppointments,
      unreadNotificationsCount,
    },
    pendingVerificationQueue: pendingQueue.map((dp) => ({
      doctorUserId: dp.userId,
      fullName: dp.user.fullName,
      email: dp.user.email,
      specialization: dp.specialization,
      qualification: dp.qualification,
      medicalRegistrationNumber: dp.medicalRegistrationNumber,
      verificationStatus: dp.verificationStatus,
      submittedAt: dp.createdAt.toISOString(),
      resubmittedAt: dp.resubmittedAt?.toISOString() ?? null,
    })),
    recentActivity: recentLogs.map((log) => ({
      id: log.id,
      action: log.action,
      eventType: log.eventType,
      actorName: log.user?.fullName ?? 'System',
      actorRole: log.user?.role ?? null,
      targetName: log.targetUser?.fullName ?? null,
      timestamp: log.timestamp.toISOString(),
    })),
  };
}

export async function listAdminUsers(query: {
  q: string;
  filter: 'ALL' | 'PATIENT' | 'DOCTOR' | 'ACTIVE' | 'SUSPENDED';
  sort: 'newest' | 'oldest' | 'name' | 'role';
  page: number;
  limit: number;
}) {
  const where: Prisma.UserWhereInput = {};

  if (query.filter === 'PATIENT') where.role = Role.PATIENT;
  if (query.filter === 'DOCTOR') where.role = Role.DOCTOR;
  if (query.filter === 'ACTIVE') where.accountStatus = AccountStatus.ACTIVE;
  if (query.filter === 'SUSPENDED') where.accountStatus = AccountStatus.SUSPENDED;

  if (query.q) {
    where.OR = [
      { fullName: { contains: query.q, mode: 'insensitive' } },
      { email: { contains: query.q, mode: 'insensitive' } },
      { phone: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.UserOrderByWithRelationInput =
    query.sort === 'oldest'
      ? { createdAt: 'asc' }
      : query.sort === 'name'
        ? { fullName: 'asc' }
        : query.sort === 'role'
          ? { role: 'asc' }
          : { createdAt: 'desc' };

  const skip = (query.page - 1) * query.limit;

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        emailVerified: true,
        phoneVerified: true,
        accountStatus: true,
        suspendedReason: true,
        createdAt: true,
        doctorProfile: {
          select: {
            verificationStatus: true,
            specialization: true,
          },
        },
      },
    }),
  ]);

  return {
    users: users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      emailVerified: u.emailVerified,
      phoneVerified: u.phoneVerified,
      accountStatus: u.accountStatus,
      suspendedReason: u.suspendedReason,
      doctorVerificationStatus: u.doctorProfile?.verificationStatus ?? null,
      specialization: u.doctorProfile?.specialization ?? null,
      createdAt: u.createdAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAdminUserById(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: true,
      suspendedReason: true,
      suspendedAt: true,
      createdAt: true,
      updatedAt: true,
      patientProfile: true,
      doctorProfile: {
        include: {
          documents: true,
        },
      },
      _count: {
        select: {
          appointments: true,
          doctorAppointments: true,
          reminders: true,
          medicalRecords: true,
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    accountStatus: user.accountStatus,
    suspendedReason: user.suspendedReason,
    suspendedAt: user.suspendedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    patientProfile: user.patientProfile
      ? {
          dateOfBirth: user.patientProfile.dateOfBirth?.toISOString().slice(0, 10) ?? null,
          gender: user.patientProfile.gender,
          address: user.patientProfile.address,
          deletionRequestedAt: user.patientProfile.deletionRequestedAt?.toISOString() ?? null,
        }
      : null,
    doctorProfile: user.doctorProfile
      ? {
          specialization: user.doctorProfile.specialization,
          qualification: user.doctorProfile.qualification,
          medicalRegistrationNumber: user.doctorProfile.medicalRegistrationNumber,
          experience: user.doctorProfile.experience,
          clinicName: user.doctorProfile.clinicName,
          verificationStatus: user.doctorProfile.verificationStatus,
          verificationNotes: user.doctorProfile.verificationNotes,
          documentsCount: user.doctorProfile.documents.length,
        }
      : null,
    counts: {
      patientAppointments: user._count.appointments,
      doctorAppointments: user._count.doctorAppointments,
      reminders: user._count.reminders,
      medicalRecords: user._count.medicalRecords,
    },
  };
}

export async function updateAdminUserAccountStatus(params: {
  adminUserId: string;
  targetUserId: string;
  accountStatus: 'ACTIVE' | 'SUSPENDED';
  reason?: string;
  req: Request;
}) {
  const ctx = getRequestContext(params.req);

  if (params.adminUserId === params.targetUserId) {
    throw new AppError(
      403,
      'Administrators cannot modify or suspend their own account status.',
      'SELF_MODIFICATION_FORBIDDEN'
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: params.targetUserId },
    select: {
      id: true,
      fullName: true,
      role: true,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: true,
    },
  });

  if (!target) {
    throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  if (target.role === Role.ADMIN) {
    throw new AppError(
      403,
      'Administrator accounts cannot be suspended from the user management console.',
      'ADMIN_ACCOUNT_PROTECTED'
    );
  }

  const isSuspending = params.accountStatus === 'SUSPENDED';
  const nextStatus = isSuspending
    ? AccountStatus.SUSPENDED
    : target.emailVerified && target.phoneVerified
      ? AccountStatus.ACTIVE
      : AccountStatus.PENDING_VERIFICATION;

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      accountStatus: nextStatus,
      suspendedReason: isSuspending ? params.reason!.trim() : null,
      suspendedAt: isSuspending ? new Date() : null,
      suspendedByAdminId: isSuspending ? params.adminUserId : null,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      accountStatus: true,
      suspendedReason: true,
    },
  });

  if (isSuspending) {
    await revokeAllUserSessions(target.id);
  }

  // Notify affected patient or doctor account
  if (target.role === Role.PATIENT) {
    await prisma.patientNotification.create({
      data: {
        userId: target.id,
        type: NotificationType.ACCOUNT,
        title: isSuspending ? 'Account suspended' : 'Account reactivated',
        message: isSuspending
          ? `Your account has been suspended by an administrator. Reason: ${params.reason!.trim()}`
          : 'Your account access has been reactivated by an administrator.',
      },
    });
  } else if (target.role === Role.DOCTOR) {
    await prisma.doctorNotification.create({
      data: {
        userId: target.id,
        type: NotificationType.ACCOUNT,
        title: isSuspending ? 'Account suspended' : 'Account reactivated',
        message: isSuspending
          ? `Your clinician account has been suspended. Reason: ${params.reason!.trim()}`
          : 'Your clinician account has been reactivated by an administrator.',
      },
    });
  }

  await recordAuditLog(
    isSuspending ? 'ADMIN_USER_SUSPENDED' : 'ADMIN_USER_REACTIVATED',
    {
      ...ctx,
      userId: params.adminUserId,
      targetUserId: target.id,
      eventType: 'ACCOUNT',
    },
    isSuspending ? { reason: params.reason!.trim() } : undefined
  );

  return {
    user: updated,
    message: isSuspending
      ? 'Account suspended and active sessions invalidated.'
      : 'Account reactivated successfully.',
  };
}

export async function listAdminDoctors(query: {
  q: string;
  verificationStatus: 'ALL' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'NEEDS_ADDITIONAL_INFO';
  accountStatus: 'ALL' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED';
  page: number;
  limit: number;
}) {
  const where: Prisma.DoctorProfileWhereInput = {};

  if (query.verificationStatus !== 'ALL') {
    where.verificationStatus = query.verificationStatus as DoctorVerificationStatus;
  }

  if (query.accountStatus !== 'ALL') {
    where.user = { accountStatus: query.accountStatus as AccountStatus };
  }

  if (query.q) {
    where.OR = [
      { specialization: { contains: query.q, mode: 'insensitive' } },
      { medicalRegistrationNumber: { contains: query.q, mode: 'insensitive' } },
      { qualification: { contains: query.q, mode: 'insensitive' } },
      { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
      { user: { email: { contains: query.q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, doctors] = await Promise.all([
    prisma.doctorProfile.count({ where }),
    prisma.doctorProfile.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            accountStatus: true,
            emailVerified: true,
            phoneVerified: true,
            createdAt: true,
          },
        },
        documents: true,
      },
    }),
  ]);

  return {
    doctors: doctors.map((dp) => ({
      userId: dp.userId,
      doctorProfileId: dp.id,
      fullName: dp.user.fullName,
      email: dp.user.email,
      phone: dp.user.phone,
      specialization: dp.specialization,
      qualification: dp.qualification,
      medicalRegistrationNumber: dp.medicalRegistrationNumber,
      experience: dp.experience,
      clinicName: dp.clinicName,
      verificationStatus: dp.verificationStatus,
      verificationNotes: dp.verificationNotes,
      accountStatus: dp.user.accountStatus,
      emailVerified: dp.user.emailVerified,
      phoneVerified: dp.user.phoneVerified,
      documentsCount: dp.documents.length,
      submittedAt: dp.createdAt.toISOString(),
      resubmittedAt: dp.resubmittedAt?.toISOString() ?? null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAdminPendingDoctors() {
  const doctors = await prisma.doctorProfile.findMany({
    where: {
      verificationStatus: {
        in: [
          DoctorVerificationStatus.PENDING,
          DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO,
          DoctorVerificationStatus.REJECTED,
        ],
      },
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          accountStatus: true,
          emailVerified: true,
          phoneVerified: true,
          createdAt: true,
        },
      },
      documents: true,
      reviewedByAdmin: {
        select: { id: true, fullName: true },
      },
    },
    orderBy: [{ verificationStatus: 'asc' }, { updatedAt: 'desc' }],
  });

  return doctors.map((dp) => ({
    userId: dp.userId,
    doctorProfileId: dp.id,
    fullName: dp.user.fullName,
    email: dp.user.email,
    phone: dp.user.phone,
    specialization: dp.specialization,
    qualification: dp.qualification,
    medicalRegistrationNumber: dp.medicalRegistrationNumber,
    experience: dp.experience,
    clinicName: dp.clinicName,
    clinicAddress: dp.clinicAddress,
    biography: dp.biography,
    consultationInfo: dp.consultationInfo,
    verificationStatus: dp.verificationStatus,
    verificationNotes: dp.verificationNotes,
    resubmissionNotes: dp.resubmissionNotes,
    reviewedByAdminName: dp.reviewedByAdmin?.fullName ?? null,
    verifiedAt: dp.verifiedAt?.toISOString() ?? null,
    rejectedAt: dp.rejectedAt?.toISOString() ?? null,
    resubmittedAt: dp.resubmittedAt?.toISOString() ?? null,
    submittedAt: dp.createdAt.toISOString(),
    accountStatus: dp.user.accountStatus,
    emailVerified: dp.user.emailVerified,
    phoneVerified: dp.user.phoneVerified,
    documents: dp.documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      documentType: doc.documentType,
      referenceCode: doc.referenceCode,
      submittedAt: doc.submittedAt.toISOString(),
    })),
  }));
}

export async function getAdminDoctorById(doctorUserId: string) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          emailVerified: true,
          phoneVerified: true,
          accountStatus: true,
          suspendedReason: true,
          createdAt: true,
        },
      },
      reviewedByAdmin: {
        select: { id: true, fullName: true },
      },
      documents: {
        orderBy: { submittedAt: 'desc' },
      },
    },
  });

  if (!dp) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_NOT_FOUND');
  }

  return {
    userId: dp.userId,
    doctorProfileId: dp.id,
    fullName: dp.user.fullName,
    email: dp.user.email,
    phone: dp.user.phone,
    accountStatus: dp.user.accountStatus,
    suspendedReason: dp.user.suspendedReason,
    emailVerified: dp.user.emailVerified,
    phoneVerified: dp.user.phoneVerified,
    specialization: dp.specialization,
    qualification: dp.qualification,
    medicalRegistrationNumber: dp.medicalRegistrationNumber,
    experience: dp.experience,
    clinicName: dp.clinicName,
    clinicAddress: dp.clinicAddress,
    biography: dp.biography,
    consultationInfo: dp.consultationInfo,
    profilePhotoUrl: dp.profilePhotoUrl,
    verificationStatus: dp.verificationStatus,
    verificationNotes: dp.verificationNotes,
    resubmissionNotes: dp.resubmissionNotes,
    reviewedByAdminName: dp.reviewedByAdmin?.fullName ?? null,
    verifiedAt: dp.verifiedAt?.toISOString() ?? null,
    rejectedAt: dp.rejectedAt?.toISOString() ?? null,
    resubmittedAt: dp.resubmittedAt?.toISOString() ?? null,
    submittedAt: dp.createdAt.toISOString(),
    documents: dp.documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      documentType: doc.documentType,
      referenceCode: doc.referenceCode,
      submittedAt: doc.submittedAt.toISOString(),
    })),
  };
}

export async function getAdminDoctorDocument(params: {
  adminUserId: string;
  doctorUserId: string;
  docId: string;
  req: Request;
}) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: params.doctorUserId },
    select: {
      id: true,
      medicalRegistrationNumber: true,
      qualification: true,
      specialization: true,
      user: { select: { fullName: true } },
      documents: { where: { id: params.docId } },
    },
  });

  if (!dp || dp.documents.length === 0) {
    throw new AppError(404, 'Verification document not found.', 'DOCUMENT_NOT_FOUND');
  }

  const doc = dp.documents[0];
  await recordAuditLog(
    'ADMIN_DOCTOR_DOCUMENT_ACCESSED',
    {
      ...getRequestContext(params.req),
      userId: params.adminUserId,
      targetUserId: params.doctorUserId,
      eventType: 'ADMIN',
    },
    { documentId: doc.id, documentType: doc.documentType }
  );

  return {
    id: doc.id,
    title: doc.title,
    documentType: doc.documentType,
    referenceCode: doc.referenceCode,
    submittedAt: doc.submittedAt.toISOString(),
    clinicianName: dp.user.fullName,
    medicalRegistrationNumber: dp.medicalRegistrationNumber,
    qualification: dp.qualification,
    specialization: dp.specialization,
    securityNotice:
      'Restricted verification record accessed via administrator-only authenticated endpoint.',
  };
}

export async function verifyDoctorByAdmin(params: {
  adminUserId: string;
  doctorUserId: string;
  notes?: string;
  req: Request;
}) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: params.doctorUserId },
    include: { user: { select: { id: true, fullName: true } } },
  });

  if (!dp) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_NOT_FOUND');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.doctorProfile.update({
      where: { id: dp.id },
      data: {
        verificationStatus: DoctorVerificationStatus.VERIFIED,
        verificationNotes: params.notes?.trim() || null,
        reviewedByAdminId: params.adminUserId,
        verifiedAt: now,
        rejectedAt: null,
      },
    });

    await tx.doctorNotification.create({
      data: {
        userId: dp.userId,
        type: NotificationType.VERIFICATION,
        title: 'Profile verified',
        message:
          'Your professional profile has been verified by an administrator. Clinician privileges are now active.',
      },
    });
  });

  await recordAuditLog(
    'ADMIN_DOCTOR_VERIFIED',
    {
      ...getRequestContext(params.req),
      userId: params.adminUserId,
      targetUserId: dp.userId,
      eventType: 'VERIFICATION',
    },
    { medicalRegistrationNumber: dp.medicalRegistrationNumber }
  );

  return {
    doctor: await getAdminDoctorById(dp.userId),
    message: `${dp.user.fullName} has been verified.`,
  };
}

export async function rejectDoctorByAdmin(params: {
  adminUserId: string;
  doctorUserId: string;
  reason: string;
  req: Request;
}) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: params.doctorUserId },
    include: { user: { select: { id: true, fullName: true } } },
  });

  if (!dp) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_NOT_FOUND');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.doctorProfile.update({
      where: { id: dp.id },
      data: {
        verificationStatus: DoctorVerificationStatus.REJECTED,
        verificationNotes: params.reason.trim(),
        reviewedByAdminId: params.adminUserId,
        rejectedAt: now,
      },
    });

    await tx.doctorNotification.create({
      data: {
        userId: dp.userId,
        type: NotificationType.VERIFICATION,
        title: 'Verification declined',
        message: `Your credential verification was declined. Reason: ${params.reason.trim()}. You may update and resubmit your credentials.`,
      },
    });
  });

  await recordAuditLog(
    'ADMIN_DOCTOR_REJECTED',
    {
      ...getRequestContext(params.req),
      userId: params.adminUserId,
      targetUserId: dp.userId,
      eventType: 'VERIFICATION',
    },
    { reason: params.reason.trim() }
  );

  return {
    doctor: await getAdminDoctorById(dp.userId),
    message: `${dp.user.fullName}'s verification was rejected.`,
  };
}

export async function requestDoctorInfoByAdmin(params: {
  adminUserId: string;
  doctorUserId: string;
  reason: string;
  req: Request;
}) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: params.doctorUserId },
    include: { user: { select: { id: true, fullName: true } } },
  });

  if (!dp) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_NOT_FOUND');
  }

  await prisma.$transaction(async (tx) => {
    await tx.doctorProfile.update({
      where: { id: dp.id },
      data: {
        verificationStatus: DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO,
        verificationNotes: params.reason.trim(),
        reviewedByAdminId: params.adminUserId,
      },
    });

    await tx.doctorNotification.create({
      data: {
        userId: dp.userId,
        type: NotificationType.VERIFICATION,
        title: 'Additional information requested',
        message: `Administrator review requires additional details: ${params.reason.trim()}`,
      },
    });
  });

  await recordAuditLog(
    'ADMIN_DOCTOR_INFO_REQUESTED',
    {
      ...getRequestContext(params.req),
      userId: params.adminUserId,
      targetUserId: dp.userId,
      eventType: 'VERIFICATION',
    },
    { reason: params.reason.trim() }
  );

  return {
    doctor: await getAdminDoctorById(dp.userId),
    message: `Additional information requested from ${dp.user.fullName}.`,
  };
}

export async function listAdminAppointments(query: {
  q: string;
  status: 'ALL' | 'UPCOMING' | 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}) {
  const where: Prisma.AppointmentWhereInput = {};
  if (query.status !== 'ALL') {
    where.status = query.status;
  }

  if (query.fromDate || query.toDate) {
    where.appointmentDate = {};
    if (query.fromDate) {
      where.appointmentDate.gte = new Date(`${query.fromDate}T00:00:00.000Z`);
    }
    if (query.toDate) {
      where.appointmentDate.lte = new Date(`${query.toDate}T23:59:59.999Z`);
    }
  }

  if (query.q) {
    where.OR = [
      { id: { contains: query.q, mode: 'insensitive' } },
      { doctorName: { contains: query.q, mode: 'insensitive' } },
      { specialization: { contains: query.q, mode: 'insensitive' } },
      { patient: { fullName: { contains: query.q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, appointments] = await Promise.all([
    prisma.appointment.count({ where }),
    prisma.appointment.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { appointmentDate: 'desc' },
      select: {
        id: true,
        doctorId: true,
        doctorName: true,
        specialization: true,
        appointmentDate: true,
        startAt: true,
        endAt: true,
        durationMinutes: true,
        timeLabel: true,
        mode: true,
        consultationType: true,
        status: true,
        rescheduledCount: true,
        createdAt: true,
        patient: {
          select: {
            id: true,
            fullName: true,
          },
        },
        doctor: {
          select: {
            id: true,
            doctorProfile: {
              select: {
                clinicName: true,
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    appointments: appointments.map((apt) => ({
      id: apt.id,
      patientId: apt.patient.id,
      patientName: apt.patient.fullName,
      doctorId: apt.doctorId,
      doctorName: apt.doctorName,
      specialization: apt.specialization,
      clinicName: apt.doctor?.doctorProfile?.clinicName ?? null,
      appointmentDate: apt.appointmentDate.toISOString(),
      startAt: (apt.startAt ?? apt.appointmentDate).toISOString(),
      endAt: (
        apt.endAt ??
        new Date((apt.startAt ?? apt.appointmentDate).getTime() + apt.durationMinutes * 60_000)
      ).toISOString(),
      durationMinutes: apt.durationMinutes,
      timeLabel: apt.timeLabel,
      mode: apt.mode,
      consultationType: apt.consultationType,
      status: apt.status,
      rescheduledCount: apt.rescheduledCount,
      createdAt: apt.createdAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAdminAnalytics() {
  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    totalAdmins,
    verifiedDoctors,
    pendingDoctors,
    rejectedDoctors,
    needsInfoDoctors,
    totalAppointments,
    upcomingAppointments,
    pendingAppointments,
    completedAppointments,
    cancelledAppointments,
    usersForTrend,
    appointmentsForTrend,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: Role.PATIENT } }),
    prisma.user.count({ where: { role: Role.DOCTOR } }),
    prisma.user.count({ where: { role: Role.ADMIN } }),
    prisma.doctorProfile.count({ where: { verificationStatus: DoctorVerificationStatus.VERIFIED } }),
    prisma.doctorProfile.count({ where: { verificationStatus: DoctorVerificationStatus.PENDING } }),
    prisma.doctorProfile.count({ where: { verificationStatus: DoctorVerificationStatus.REJECTED } }),
    prisma.doctorProfile.count({
      where: { verificationStatus: DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO },
    }),
    prisma.appointment.count(),
    prisma.appointment.count({ where: { status: 'UPCOMING' } }),
    prisma.appointment.count({ where: { status: 'PENDING' } }),
    prisma.appointment.count({ where: { status: 'COMPLETED' } }),
    prisma.appointment.count({ where: { status: 'CANCELLED' } }),
    prisma.user.findMany({
      select: { createdAt: true, role: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.appointment.findMany({
      select: { appointmentDate: true },
      orderBy: { appointmentDate: 'asc' },
    }),
  ]);

  // Group registrations by YYYY-MM-DD from real DB timestamps
  const registrationMap = new Map<string, { date: string; patients: number; doctors: number }>();
  for (const u of usersForTrend) {
    const key = u.createdAt.toISOString().slice(0, 10);
    const entry = registrationMap.get(key) ?? { date: key, patients: 0, doctors: 0 };
    if (u.role === Role.PATIENT) entry.patients += 1;
    if (u.role === Role.DOCTOR) entry.doctors += 1;
    registrationMap.set(key, entry);
  }

  const appointmentTrendMap = new Map<string, number>();
  for (const a of appointmentsForTrend) {
    const key = a.appointmentDate.toISOString().slice(0, 10);
    appointmentTrendMap.set(key, (appointmentTrendMap.get(key) ?? 0) + 1);
  }

  return {
    totals: {
      totalUsers,
      totalPatients,
      totalDoctors,
      totalAdmins,
      verifiedDoctors,
      pendingVerifications: pendingDoctors + needsInfoDoctors,
      totalAppointments,
    },
    userRoleDistribution: [
      { label: 'Patients', count: totalPatients },
      { label: 'Doctors', count: totalDoctors },
    ],
    doctorVerificationDistribution: [
      { label: 'Pending', count: pendingDoctors },
      { label: 'Verified', count: verifiedDoctors },
      { label: 'Rejected', count: rejectedDoctors },
      { label: 'Needs Info', count: needsInfoDoctors },
    ],
    appointmentDistribution: [
      { label: 'Upcoming', count: upcomingAppointments },
      { label: 'Pending', count: pendingAppointments },
      { label: 'Completed', count: completedAppointments },
      { label: 'Cancelled', count: cancelledAppointments },
    ],
    registrationTrends: Array.from(registrationMap.values()),
    appointmentTrends: Array.from(appointmentTrendMap.entries()).map(([date, count]) => ({
      date,
      count,
    })),
  };
}

export async function listAdminAuditLogs(query: {
  q: string;
  eventType: 'ALL' | 'ADMIN' | 'VERIFICATION' | 'ACCOUNT' | 'SECURITY' | 'AUTH';
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}) {
  const where: Prisma.AuditLogWhereInput = {};

  if (query.eventType !== 'ALL') {
    where.eventType = query.eventType;
  }

  if (query.fromDate || query.toDate) {
    where.timestamp = {
      ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
      ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
    };
  }

  if (query.q) {
    where.OR = [
      { action: { contains: query.q, mode: 'insensitive' } },
      { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
      { user: { email: { contains: query.q, mode: 'insensitive' } } },
      { targetUser: { fullName: { contains: query.q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { timestamp: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
        targetUser: { select: { id: true, fullName: true, email: true, role: true } },
      },
    }),
  ]);

  return {
    logs: logs.map((log) => ({
      id: log.id,
      action: log.action,
      eventType: log.eventType,
      actor: log.user
        ? { id: log.user.id, fullName: log.user.fullName, role: log.user.role }
        : { id: null, fullName: 'System / Anonymous', role: null },
      target: log.targetUser
        ? { id: log.targetUser.id, fullName: log.targetUser.fullName, role: log.targetUser.role }
        : null,
      ipAddress: log.ipAddress,
      metadata: sanitizeAuditMetadata(log.metadata),
      timestamp: log.timestamp.toISOString(),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAdminNotifications(adminUserId: string) {
  const notifications = await prisma.adminNotification.findMany({
    where: { userId: adminUserId },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  return notifications.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    relatedUserId: n.relatedUserId,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));
}

export async function markAdminNotificationRead(adminUserId: string, notificationId: string) {
  const updated = await prisma.adminNotification.updateMany({
    where: { id: notificationId, userId: adminUserId },
    data: { isRead: true },
  });

  if (updated.count === 0) {
    throw new AppError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }

  return { message: 'Notification marked as read.' };
}

export async function markAllAdminNotificationsRead(adminUserId: string) {
  await prisma.adminNotification.updateMany({
    where: { userId: adminUserId, isRead: false },
    data: { isRead: true },
  });
  return { message: 'All notifications marked as read.' };
}

export async function getAdminSettings(adminUserId: string, currentSessionId: string) {
  const [user, adminProfile, sessions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: adminUserId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        createdAt: true,
      },
    }),
    prisma.adminProfile.upsert({
      where: { userId: adminUserId },
      create: { userId: adminUserId },
      update: {},
    }),
    prisma.session.findMany({
      where: { userId: adminUserId, revokedAt: null, expiresAt: { gt: new Date() } },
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

  if (!user) {
    throw new AppError(404, 'Admin account not found.', 'NOT_FOUND');
  }

  return {
    account: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      department: adminProfile.department,
      createdAt: user.createdAt.toISOString(),
    },
    preferences: {
      emailNotificationsEnabled: adminProfile.emailNotificationsEnabled,
      securityAlertsEnabled: adminProfile.securityAlertsEnabled,
      compactTables: adminProfile.compactTables,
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

export async function updateAdminSettings(
  adminUserId: string,
  currentSessionId: string,
  input: {
    fullName?: string;
    department?: string;
    emailNotificationsEnabled?: boolean;
    securityAlertsEnabled?: boolean;
    compactTables?: boolean;
  },
  req: Request
) {
  await prisma.$transaction(async (tx) => {
    if (input.fullName !== undefined) {
      await tx.user.update({
        where: { id: adminUserId },
        data: { fullName: input.fullName.trim() },
      });
    }

    await tx.adminProfile.upsert({
      where: { userId: adminUserId },
      create: {
        userId: adminUserId,
        ...(input.department !== undefined ? { department: input.department.trim() } : {}),
        ...(input.emailNotificationsEnabled !== undefined
          ? { emailNotificationsEnabled: input.emailNotificationsEnabled }
          : {}),
        ...(input.securityAlertsEnabled !== undefined
          ? { securityAlertsEnabled: input.securityAlertsEnabled }
          : {}),
        ...(input.compactTables !== undefined ? { compactTables: input.compactTables } : {}),
      },
      update: {
        ...(input.department !== undefined ? { department: input.department.trim() } : {}),
        ...(input.emailNotificationsEnabled !== undefined
          ? { emailNotificationsEnabled: input.emailNotificationsEnabled }
          : {}),
        ...(input.securityAlertsEnabled !== undefined
          ? { securityAlertsEnabled: input.securityAlertsEnabled }
          : {}),
        ...(input.compactTables !== undefined ? { compactTables: input.compactTables } : {}),
      },
    });
  });

  await recordAuditLog('ADMIN_SETTINGS_UPDATED', {
    ...getRequestContext(req),
    userId: adminUserId,
    eventType: 'ADMIN',
  });

  return {
    settings: await getAdminSettings(adminUserId, currentSessionId),
    message: 'Administrator settings updated.',
  };
}

export async function changeAdminPassword(
  adminUserId: string,
  input: { currentPassword: string; newPassword: string },
  req: Request,
  res: Response
) {
  const ctx = getRequestContext(req);
  const user = await prisma.user.findUnique({ where: { id: adminUserId } });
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
    await recordAuditLog('ADMIN_PASSWORD_CHANGE_FAILED', {
      ...ctx,
      userId: adminUserId,
      eventType: 'SECURITY',
    });
    throw new AppError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: adminUserId },
    data: { passwordHash: newHash },
  });

  if (req.authSession) {
    await prisma.session.updateMany({
      where: { userId: adminUserId, id: { not: req.authSession.id }, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const csrfToken = await rotateSessionIfNeeded({
      sessionId: req.authSession.id,
      lastRotatedAt: req.authSession.lastRotatedAt,
      csrfToken: req.authSession.csrfToken,
      res,
      force: true,
    });

    await recordAuditLog('ADMIN_PASSWORD_CHANGED', {
      ...ctx,
      userId: adminUserId,
      eventType: 'SECURITY',
    });
    return { message: 'Password updated successfully.', csrfToken };
  }

  await recordAuditLog('ADMIN_PASSWORD_CHANGED', {
    ...ctx,
    userId: adminUserId,
    eventType: 'SECURITY',
  });
  return { message: 'Password updated successfully.' };
}

export async function revokeOtherAdminSession(
  adminUserId: string,
  targetSessionId: string,
  currentSessionId: string,
  req: Request
) {
  if (targetSessionId === currentSessionId) {
    throw new AppError(400, 'Use logout to end your current session.', 'CANNOT_REVOKE_CURRENT');
  }

  const updated = await prisma.session.updateMany({
    where: { id: targetSessionId, userId: adminUserId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  if (updated.count === 0) {
    throw new AppError(404, 'Session not found.', 'SESSION_NOT_FOUND');
  }

  await recordAuditLog('ADMIN_SESSION_REVOKED', {
    ...getRequestContext(req),
    userId: adminUserId,
    eventType: 'SECURITY',
  });
  return { message: 'Session revoked.' };
}
