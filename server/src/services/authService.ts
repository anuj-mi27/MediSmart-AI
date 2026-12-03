import { AccountStatus, DoctorVerificationStatus, NotificationType, Prisma, Role } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import {
  generateRandomToken,
  generateUniqueEntityCode,
  hashPassword,
  hashVerificationToken,
  verifyDummyPassword,
  verifyPassword,
} from '../utils/crypto.js';
import { AppError } from '../utils/httpError.js';
import { normalizeEmail, normalizePhone } from '../utils/normalize.js';
import { notifyAllAdmins } from './adminService.js';
import { recordAuditLog } from './auditService.js';
import { sendPasswordResetEmail, sendVerificationEmail } from './emailService.js';
import {
  clearSessionCookies,
  createSession,
  revokeAllUserSessions,
  revokeSessionById,
} from './sessionService.js';

export interface PublicUserDto {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: AccountStatus;
  patientCode: string | null;
  doctorProfile: {
    doctorCode: string | null;
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName: string | null;
    verificationStatus: DoctorVerificationStatus;
  } | null;
  createdAt: string;
}

export function toPublicUserDto(user: {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: AccountStatus;
  createdAt: Date;
  patientProfile?: {
    patientCode: string | null;
  } | null;
  doctorProfile?: {
    doctorCode: string | null;
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName: string | null;
    verificationStatus: DoctorVerificationStatus;
  } | null;
}): PublicUserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    accountStatus: user.accountStatus,
    patientCode: user.patientProfile?.patientCode ?? null,
    doctorProfile: user.doctorProfile
      ? {
          doctorCode: user.doctorProfile.doctorCode ?? null,
          specialization: user.doctorProfile.specialization,
          qualification: user.doctorProfile.qualification,
          medicalRegistrationNumber: user.doctorProfile.medicalRegistrationNumber,
          experience: user.doctorProfile.experience,
          clinicName: user.doctorProfile.clinicName,
          verificationStatus: user.doctorProfile.verificationStatus,
        }
      : null,
    createdAt: user.createdAt.toISOString(),
  };
}

async function allocateUniquePatientCode(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateUniqueEntityCode('PT');
    const existing = await tx.patientProfile.findUnique({
      where: { patientCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new AppError(500, 'Unable to allocate unique Patient ID. Please try again.', 'ID_GENERATION_FAILED');
}

async function allocateUniqueDoctorCode(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateUniqueEntityCode('DR');
    const existing = await tx.doctorProfile.findUnique({
      where: { doctorCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new AppError(500, 'Unable to allocate unique Doctor ID. Please try again.', 'ID_GENERATION_FAILED');
}

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

async function issueEmailVerificationToken(userId: string): Promise<string> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + env.EMAIL_VERIFICATION_TTL_MINUTES * 60 * 1000);

  await prisma.verificationToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });

  await prisma.verificationToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

export async function checkRegistrationAvailability(
  input: {
    email: string;
    phone: string;
    medicalRegistrationNumber?: string;
  },
  req: Request
) {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedPhone = normalizePhone(input.phone);
  const regNumber = input.medicalRegistrationNumber?.trim().toUpperCase();
  const ctx = getRequestContext(req);

  const [existingByEmail, existingByPhone, existingLicense] = await Promise.all([
    prisma.user.findUnique({
      where: { normalizedEmail },
      select: { id: true, emailVerified: true, accountStatus: true },
    }),
    prisma.user.findUnique({
      where: { normalizedPhone },
      select: { id: true },
    }),
    regNumber
      ? prisma.doctorProfile.findUnique({
          where: { medicalRegistrationNumber: regNumber },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (existingByEmail && !existingByEmail.emailVerified && existingByEmail.accountStatus === AccountStatus.PENDING_VERIFICATION) {
    await recordAuditLog('REGISTER_AVAILABILITY_PENDING_EMAIL', ctx, { userId: existingByEmail.id });
    throw new AppError(
      409,
      'An account with this email is already registered and awaiting email verification. Please check your inbox or resend the verification email.',
      'EMAIL_PENDING_VERIFICATION'
    );
  }

  if (existingByEmail || existingByPhone || existingLicense) {
    await recordAuditLog('REGISTER_AVAILABILITY_CONFLICT', ctx);
    throw new AppError(
      409,
      'Unable to complete registration with the provided details. Please verify your information or sign in.',
      'REGISTRATION_UNAVAILABLE'
    );
  }

  return { available: true };
}

export async function syncOrResolveSupabaseUser(sbUser: SupabaseUser) {
  const email = (sbUser.email ?? '').trim();
  const normalized = email ? normalizeEmail(email) : '';
  const isEmailConfirmed = Boolean(sbUser.email_confirmed_at);

  let user = await prisma.user.findFirst({
    where: {
      OR: [
        { supabaseUserId: sbUser.id },
        ...(normalized ? [{ normalizedEmail: normalized }] : []),
      ],
    },
    include: { doctorProfile: true, patientProfile: true },
  });

  if (user) {
    const needsLink = user.supabaseUserId !== sbUser.id;
    const needsEmailVerify = isEmailConfirmed && !user.emailVerified;
    const needsPatientProfile =
      user.role === Role.PATIENT && (!user.patientProfile || !user.patientProfile.patientCode);
    const needsDoctorCode =
      user.role === Role.DOCTOR && user.doctorProfile && !user.doctorProfile.doctorCode;

    if (needsLink || needsEmailVerify || needsPatientProfile || needsDoctorCode) {
      user = await prisma.$transaction(async (tx) => {
        const nextStatus =
          needsEmailVerify && user!.accountStatus === AccountStatus.PENDING_VERIFICATION
            ? AccountStatus.ACTIVE
            : user!.accountStatus;

        if (needsPatientProfile) {
          const patientCode = await allocateUniquePatientCode(tx);
          await tx.patientProfile.upsert({
            where: { userId: user!.id },
            create: { userId: user!.id, patientCode },
            update: { patientCode },
          });
        }

        if (needsDoctorCode) {
          const doctorCode = await allocateUniqueDoctorCode(tx);
          await tx.doctorProfile.update({
            where: { userId: user!.id },
            data: { doctorCode },
          });
        }

        return tx.user.update({
          where: { id: user!.id },
          data: {
            supabaseUserId: sbUser.id,
            ...(needsEmailVerify ? { emailVerified: true, accountStatus: nextStatus } : {}),
          },
          include: { doctorProfile: true, patientProfile: true },
        });
      });
    }

    return user;
  }

  if (!email) {
    return null;
  }

  // Fallback provisioning from Supabase user_metadata (public signup can never assign ADMIN).
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim().length >= 2
      ? meta.full_name.trim()
      : email.split('@')[0] || 'MediSmart User';
  const rawPhone =
    typeof meta.phone === 'string' && meta.phone.trim().length >= 7
      ? meta.phone.trim()
      : `+0${sbUser.id.replace(/\D/g, '').slice(0, 10) || '0000000000'}`;
  const normalizedPhone = normalizePhone(rawPhone);
  const requestedRole = meta.requested_role === 'DOCTOR' ? Role.DOCTOR : Role.PATIENT;

  const phoneCollision = await prisma.user.findUnique({
    where: { normalizedPhone },
    select: { id: true },
  });
  const safePhone = phoneCollision
    ? `+0${sbUser.id.replace(/[^0-9]/g, '').slice(0, 10) || Date.now().toString().slice(-10)}`
    : normalizedPhone;

  const regNumber =
    typeof meta.medical_registration_number === 'string'
      ? meta.medical_registration_number.trim().toUpperCase()
      : '';

  if (requestedRole === Role.DOCTOR && regNumber) {
    user = await prisma.$transaction(async (tx) => {
      const doctorCode = await allocateUniqueDoctorCode(tx);
      return tx.user.create({
        data: {
          supabaseUserId: sbUser.id,
          fullName,
          email,
          normalizedEmail: normalized,
          phone: safePhone,
          normalizedPhone: safePhone,
          passwordHash: null,
          role: Role.DOCTOR,
          emailVerified: isEmailConfirmed,
          phoneVerified: false,
          accountStatus: isEmailConfirmed
            ? AccountStatus.ACTIVE
            : AccountStatus.PENDING_VERIFICATION,
          termsAcceptedAt: new Date(),
          doctorProfile: {
            create: {
              doctorCode,
              specialization:
                typeof meta.specialization === 'string' && meta.specialization.trim()
                  ? meta.specialization.trim()
                  : 'General Practice',
              qualification:
                typeof meta.qualification === 'string' && meta.qualification.trim()
                  ? meta.qualification.trim()
                  : 'MD',
              medicalRegistrationNumber: regNumber,
              experience:
                typeof meta.experience === 'number' && Number.isInteger(meta.experience)
                  ? meta.experience
                  : 0,
              clinicName:
                typeof meta.clinic_name === 'string' && meta.clinic_name.trim()
                  ? meta.clinic_name.trim()
                  : null,
              verificationStatus: DoctorVerificationStatus.PENDING,
            },
          },
        },
        include: { doctorProfile: true, patientProfile: true },
      });
    });
  } else {
    user = await prisma.$transaction(async (tx) => {
      const patientCode = await allocateUniquePatientCode(tx);
      return tx.user.create({
        data: {
          supabaseUserId: sbUser.id,
          fullName,
          email,
          normalizedEmail: normalized,
          phone: safePhone,
          normalizedPhone: safePhone,
          passwordHash: null,
          role: Role.PATIENT,
          emailVerified: isEmailConfirmed,
          phoneVerified: false,
          accountStatus: isEmailConfirmed
            ? AccountStatus.ACTIVE
            : AccountStatus.PENDING_VERIFICATION,
          termsAcceptedAt: new Date(),
          patientProfile: {
            create: {
              patientCode,
            },
          },
        },
        include: { doctorProfile: true, patientProfile: true },
      });
    });
  }

  return user;
}

export async function registerPatient(
  input: {
    fullName: string;
    email: string;
    phone: string;
    supabaseUserId?: string;
    password?: string;
  },
  req: Request,
  res: Response
) {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedPhone = normalizePhone(input.phone);
  const ctx = getRequestContext(req);

  if (!input.supabaseUserId && env.NODE_ENV !== 'test') {
    throw new AppError(
      400,
      'Registration must be completed through Supabase Auth.',
      'SUPABASE_AUTH_REQUIRED'
    );
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { normalizedEmail },
        { normalizedPhone },
        ...(input.supabaseUserId ? [{ supabaseUserId: input.supabaseUserId }] : []),
      ],
    },
    select: { id: true },
  });

  if (existing) {
    await recordAuditLog('REGISTER_PATIENT_DUPLICATE_BLOCKED', ctx);
    throw new AppError(
      409,
      'Unable to complete registration with the provided details. Please verify your information or sign in.',
      'REGISTRATION_UNAVAILABLE'
    );
  }

  const passwordHash = input.password ? await hashPassword(input.password) : null;

  const user = await prisma.$transaction(async (tx) => {
    const patientCode = await allocateUniquePatientCode(tx);
    return tx.user.create({
      data: {
        supabaseUserId: input.supabaseUserId ?? null,
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        normalizedEmail,
        phone: normalizedPhone,
        normalizedPhone,
        passwordHash,
        role: Role.PATIENT,
        emailVerified: false,
        phoneVerified: false,
        accountStatus: AccountStatus.PENDING_VERIFICATION,
        termsAcceptedAt: new Date(),
        patientProfile: {
          create: {
            patientCode,
          },
        },
      },
      include: {
        patientProfile: true,
        doctorProfile: true,
      },
    });
  });

  if (input.supabaseUserId) {
    await recordAuditLog('USER_REGISTERED_PATIENT_SUPABASE', { ...ctx, userId: user.id });
    return {
      user: toPublicUserDto(user),
      message:
        'Account created. Please check your email inbox and click the confirmation link to continue.',
    };
  }

  const rawToken = await issueEmailVerificationToken(user.id);
  try {
    await sendVerificationEmail({
      toEmail: user.email,
      fullName: user.fullName,
      rawToken,
    });
  } catch (err) {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    throw err;
  }

  const { csrfToken } = await createSession({
    userId: user.id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    res,
  });

  await recordAuditLog('USER_REGISTERED_PATIENT', { ...ctx, userId: user.id });

  return {
    user: toPublicUserDto(user),
    csrfToken,
    message: 'Account created. Please verify your email address to activate your account.',
  };
}

export async function registerDoctor(
  input: {
    fullName: string;
    email: string;
    phone: string;
    supabaseUserId?: string;
    password?: string;
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName?: string;
  },
  req: Request,
  res: Response
) {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedPhone = normalizePhone(input.phone);
  const regNumber = input.medicalRegistrationNumber.trim().toUpperCase();
  const ctx = getRequestContext(req);

  if (!input.supabaseUserId && env.NODE_ENV !== 'test') {
    throw new AppError(
      400,
      'Registration must be completed through Supabase Auth.',
      'SUPABASE_AUTH_REQUIRED'
    );
  }

  const [existingUser, existingLicense] = await Promise.all([
    prisma.user.findFirst({
      where: {
        OR: [
          { normalizedEmail },
          { normalizedPhone },
          ...(input.supabaseUserId ? [{ supabaseUserId: input.supabaseUserId }] : []),
        ],
      },
      select: { id: true },
    }),
    prisma.doctorProfile.findUnique({
      where: { medicalRegistrationNumber: regNumber },
      select: { id: true },
    }),
  ]);

  if (existingUser || existingLicense) {
    await recordAuditLog('REGISTER_DOCTOR_DUPLICATE_BLOCKED', ctx);
    throw new AppError(
      409,
      'Unable to complete registration with the provided details. Please verify your information or sign in.',
      'REGISTRATION_UNAVAILABLE'
    );
  }

  const passwordHash = input.password ? await hashPassword(input.password) : null;

  const user = await prisma.$transaction(async (tx) => {
    const doctorCode = await allocateUniqueDoctorCode(tx);
    const createdUser = await tx.user.create({
      data: {
        supabaseUserId: input.supabaseUserId ?? null,
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        normalizedEmail,
        phone: normalizedPhone,
        normalizedPhone,
        passwordHash,
        role: Role.DOCTOR,
        emailVerified: false,
        phoneVerified: false,
        accountStatus: AccountStatus.PENDING_VERIFICATION,
        termsAcceptedAt: new Date(),
        doctorProfile: {
          create: {
            doctorCode,
            specialization: input.specialization.trim(),
            qualification: input.qualification.trim(),
            medicalRegistrationNumber: regNumber,
            experience: input.experience,
            clinicName: input.clinicName?.trim() || null,
            verificationStatus: DoctorVerificationStatus.PENDING,
            documents: {
              create: {
                title: `Medical Registration Credential (${regNumber})`,
                documentType: 'LICENSE_DECLARATION',
                referenceCode: regNumber,
              },
            },
          },
        },
      },
      include: {
        doctorProfile: true,
        patientProfile: true,
      },
    });

    return createdUser;
  });

  if (input.supabaseUserId) {
    await recordAuditLog('USER_REGISTERED_DOCTOR_SUPABASE', { ...ctx, userId: user.id });
    await notifyAllAdmins({
      type: NotificationType.VERIFICATION,
      title: 'New doctor verification pending',
      message: `${user.fullName} (${input.specialization.trim()}) registered and is awaiting credential verification.`,
      relatedUserId: user.id,
    });

    return {
      user: toPublicUserDto(user),
      message:
        'Doctor account created in pending verification state. Please check your email inbox to confirm your email address; clinical privileges remain pending administrator review.',
    };
  }

  const rawToken = await issueEmailVerificationToken(user.id);
  try {
    await sendVerificationEmail({
      toEmail: user.email,
      fullName: user.fullName,
      rawToken,
    });
  } catch (err) {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    throw err;
  }

  const { csrfToken } = await createSession({
    userId: user.id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    res,
  });

  await recordAuditLog('USER_REGISTERED_DOCTOR', { ...ctx, userId: user.id });
  await notifyAllAdmins({
    type: NotificationType.VERIFICATION,
    title: 'New doctor verification pending',
    message: `${user.fullName} (${input.specialization.trim()}) registered and is awaiting credential verification.`,
    relatedUserId: user.id,
  });

  return {
    user: toPublicUserDto(user),
    csrfToken,
    message:
      'Doctor account created in pending verification state. Please verify your email address; clinical privileges remain pending administrator review.',
  };
}

export async function loginUser(
  input: { email: string; password: string },
  req: Request,
  res: Response
) {
  const normalizedEmail = normalizeEmail(input.email);
  const ctx = getRequestContext(req);

  const user = await prisma.user.findUnique({
    where: { normalizedEmail },
    include: { doctorProfile: true, patientProfile: true },
  });

  if (!user || !user.passwordHash) {
    await verifyDummyPassword(input.password);
    await recordAuditLog('LOGIN_FAILED', ctx, { reason: 'INVALID_CREDENTIALS' });
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await verifyPassword(user.passwordHash, input.password);
  if (!passwordMatches) {
    await recordAuditLog('LOGIN_FAILED', { ...ctx, userId: user.id }, { reason: 'INVALID_CREDENTIALS' });
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (
    user.accountStatus === AccountStatus.SUSPENDED ||
    user.accountStatus === AccountStatus.LOCKED
  ) {
    await recordAuditLog(
      'LOGIN_BLOCKED_ACCOUNT_STATUS',
      { ...ctx, userId: user.id },
      { accountStatus: user.accountStatus }
    );
    throw new AppError(
      403,
      'Your account is currently unavailable. Please contact support.',
      'ACCOUNT_UNAVAILABLE'
    );
  }

  const { csrfToken } = await createSession({
    userId: user.id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    res,
  });

  await recordAuditLog('USER_LOGIN_SUCCESS', { ...ctx, userId: user.id });

  return {
    user: toPublicUserDto(user),
    csrfToken,
    message: 'Signed in successfully.',
  };
}

export async function logoutUser(req: Request, res: Response) {
  const ctx = getRequestContext(req);

  if (req.authSession) {
    if (req.authSession.authMethod !== 'bearer') {
      await revokeSessionById(req.authSession.id);
    }
    await recordAuditLog('USER_LOGOUT', { ...ctx, userId: req.authUser?.id });
  }

  clearSessionCookies(res);
  return { message: 'Signed out successfully.' };
}

export async function verifyEmailToken(rawToken: string, req: Request) {
  const tokenHash = hashVerificationToken(rawToken);
  const ctx = getRequestContext(req);

  const tokenRecord = await prisma.verificationToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!tokenRecord) {
    await recordAuditLog('EMAIL_VERIFICATION_INVALID_TOKEN', ctx);
    throw new AppError(400, 'Verification link is invalid or has expired.', 'INVALID_TOKEN');
  }

  if (tokenRecord.usedAt) {
    await recordAuditLog('EMAIL_VERIFICATION_REUSE_ATTEMPT', {
      ...ctx,
      userId: tokenRecord.userId,
    });
    throw new AppError(400, 'This verification link has already been used.', 'TOKEN_ALREADY_USED');
  }

  if (tokenRecord.expiresAt < new Date()) {
    await recordAuditLog('EMAIL_VERIFICATION_EXPIRED', {
      ...ctx,
      userId: tokenRecord.userId,
    });
    throw new AppError(
      400,
      'This verification link has expired. Please request a new verification email.',
      'TOKEN_EXPIRED'
    );
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const claimed = await tx.verificationToken.updateMany({
      where: { id: tokenRecord.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (claimed.count !== 1) {
      throw new AppError(400, 'This verification link has already been used.', 'TOKEN_ALREADY_USED');
    }

    await tx.verificationToken.updateMany({
      where: { userId: tokenRecord.userId, usedAt: null },
      data: { usedAt: new Date() },
    });

    const nextStatus =
      tokenRecord.user.accountStatus === AccountStatus.PENDING_VERIFICATION
        ? AccountStatus.ACTIVE
        : tokenRecord.user.accountStatus;

    if (tokenRecord.user.role === Role.PATIENT) {
      const existingPatientProfile = await tx.patientProfile.findUnique({
        where: { userId: tokenRecord.userId },
        select: { id: true, patientCode: true },
      });
      if (!existingPatientProfile || !existingPatientProfile.patientCode) {
        const patientCode = await allocateUniquePatientCode(tx);
        await tx.patientProfile.upsert({
          where: { userId: tokenRecord.userId },
          create: { userId: tokenRecord.userId, patientCode },
          update: { patientCode },
        });
      }
    } else if (tokenRecord.user.role === Role.DOCTOR) {
      const existingDoctorProfile = await tx.doctorProfile.findUnique({
        where: { userId: tokenRecord.userId },
        select: { id: true, doctorCode: true },
      });
      if (existingDoctorProfile && !existingDoctorProfile.doctorCode) {
        const doctorCode = await allocateUniqueDoctorCode(tx);
        await tx.doctorProfile.update({
          where: { userId: tokenRecord.userId },
          data: { doctorCode },
        });
      }
    }

    return tx.user.update({
      where: { id: tokenRecord.userId },
      data: {
        emailVerified: true,
        accountStatus: nextStatus,
      },
      include: { doctorProfile: true, patientProfile: true },
    });
  });

  await recordAuditLog('EMAIL_VERIFIED', { ...ctx, userId: updatedUser.id });

  return {
    user: toPublicUserDto(updatedUser),
    message: 'Email address verified successfully.',
  };
}

export async function resendVerificationEmail(email: string, req: Request) {
  const normalizedEmail = normalizeEmail(email);
  const ctx = getRequestContext(req);

  const user = await prisma.user.findUnique({
    where: { normalizedEmail },
  });

  if (
    user &&
    !user.emailVerified &&
    user.accountStatus !== AccountStatus.SUSPENDED &&
    user.accountStatus !== AccountStatus.LOCKED
  ) {
    const rawToken = await issueEmailVerificationToken(user.id);
    await sendVerificationEmail({
      toEmail: user.email,
      fullName: user.fullName,
      rawToken,
    });
    await recordAuditLog('EMAIL_VERIFICATION_RESENT', { ...ctx, userId: user.id });
  } else {
    await recordAuditLog('EMAIL_VERIFICATION_RESEND_IGNORED', ctx);
  }

  return {
    message:
      'If an unverified account matches that email address, a new verification link has been sent.',
  };
}

export async function requestPasswordReset(email: string, req: Request) {
  const normalizedEmail = normalizeEmail(email);
  const ctx = getRequestContext(req);

  const user = await prisma.user.findUnique({
    where: { normalizedEmail },
  });

  if (
    user &&
    user.accountStatus !== AccountStatus.SUSPENDED &&
    user.accountStatus !== AccountStatus.LOCKED
  ) {
    const rawToken = generateRandomToken(32);
    const tokenHash = hashVerificationToken(rawToken);
    const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

    await prisma.passwordReset.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await sendPasswordResetEmail({
      toEmail: user.email,
      fullName: user.fullName,
      rawToken,
    });

    await recordAuditLog('PASSWORD_RESET_REQUESTED', { ...ctx, userId: user.id });
  } else {
    await recordAuditLog('PASSWORD_RESET_REQUEST_IGNORED', ctx);
  }

  return {
    message:
      'If an account with that email exists, a password reset link has been sent.',
  };
}

export async function resetPasswordWithToken(
  input: { token: string; password: string },
  req: Request,
  res: Response
) {
  const tokenHash = hashVerificationToken(input.token);
  const ctx = getRequestContext(req);

  const resetRecord = await prisma.passwordReset.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!resetRecord) {
    await recordAuditLog('PASSWORD_RESET_INVALID_TOKEN', ctx);
    throw new AppError(400, 'Password reset link is invalid or has expired.', 'INVALID_TOKEN');
  }

  if (resetRecord.usedAt) {
    await recordAuditLog('PASSWORD_RESET_REUSE_ATTEMPT', {
      ...ctx,
      userId: resetRecord.userId,
    });
    throw new AppError(400, 'This password reset link has already been used.', 'TOKEN_ALREADY_USED');
  }

  if (resetRecord.expiresAt < new Date()) {
    await recordAuditLog('PASSWORD_RESET_EXPIRED', {
      ...ctx,
      userId: resetRecord.userId,
    });
    throw new AppError(
      400,
      'This password reset link has expired. Please request a new one.',
      'TOKEN_EXPIRED'
    );
  }

  const newPasswordHash = await hashPassword(input.password);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordReset.updateMany({
      where: { id: resetRecord.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (claimed.count !== 1) {
      throw new AppError(400, 'This password reset link has already been used.', 'TOKEN_ALREADY_USED');
    }

    await tx.passwordReset.updateMany({
      where: { userId: resetRecord.userId, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.user.update({
      where: { id: resetRecord.userId },
      data: { passwordHash: newPasswordHash },
    });
  });

  await revokeAllUserSessions(resetRecord.userId);
  clearSessionCookies(res);

  await recordAuditLog('PASSWORD_RESET_COMPLETED', { ...ctx, userId: resetRecord.userId });

  return {
    message: 'Your password has been reset successfully. Please sign in with your new password.',
  };
}
