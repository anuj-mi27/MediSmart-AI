import type { Request } from 'express';
import {
  AccountStatus,
  DoctorVerificationStatus,
  MedicalRecordCategory,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { recordAuditLog } from './auditService.js';
import { privateStorage } from './storageService.js';
import { validateUploadedMedicalFile } from '../utils/fileValidation.js';
import { AppError } from '../utils/httpError.js';
import type {
  createRecordPermissionSchema,
  listPatientRecordsQuerySchema,
  updateRecordMetadataSchema,
  updateRecordPermissionSchema,
  uploadRecordMetadataSchema,
} from '../validation/recordSchemas.js';

function getAuditCtx(actorId: string, targetUserId: string | null, req?: Request) {
  return {
    userId: actorId,
    targetUserId,
    eventType: 'ACCOUNT' as const,
    ipAddress: req?.ip ?? null,
    userAgent: req?.get('user-agent') ?? null,
  };
}

function defaultTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return (withoutExt || 'Medical Document').slice(0, 140);
}

async function validateOptionalDoctorAndAppointment(params: {
  patientId: string;
  doctorId?: string | null;
  appointmentId?: string | null;
}) {
  let resolvedDoctorId: string | null = params.doctorId ?? null;
  const resolvedAppointmentId: string | null = params.appointmentId ?? null;

  if (resolvedAppointmentId) {
    const apt = await prisma.appointment.findUnique({
      where: { id: resolvedAppointmentId },
      select: { id: true, patientId: true, doctorId: true },
    });
    if (!apt || apt.patientId !== params.patientId) {
      throw new AppError(
        400,
        'Associated appointment does not belong to this patient.',
        'INVALID_APPOINTMENT_LINK'
      );
    }
    if (resolvedDoctorId && apt.doctorId && apt.doctorId !== resolvedDoctorId) {
      throw new AppError(
        400,
        'Selected doctor does not match the selected appointment.',
        'DOCTOR_APPOINTMENT_MISMATCH'
      );
    }
    if (!resolvedDoctorId && apt.doctorId) {
      resolvedDoctorId = apt.doctorId;
    }
  }

  if (resolvedDoctorId) {
    const doctor = await prisma.user.findUnique({
      where: { id: resolvedDoctorId },
      include: { doctorProfile: true },
    });
    if (
      !doctor ||
      doctor.role !== Role.DOCTOR ||
      doctor.accountStatus !== AccountStatus.ACTIVE ||
      doctor.doctorProfile?.verificationStatus !== DoctorVerificationStatus.VERIFIED
    ) {
      throw new AppError(
        400,
        'Associated doctor must be a verified active clinician.',
        'INVALID_DOCTOR_LINK'
      );
    }
  }

  return { doctorId: resolvedDoctorId, appointmentId: resolvedAppointmentId };
}

type FullRecordRow = Prisma.MedicalRecordGetPayload<{
  include: {
    uploadedBy: { select: { id: true; fullName: true; role: true } };
    doctor: {
      select: {
        id: true;
        fullName: true;
        doctorProfile: { select: { specialization: true } };
      };
    };
    appointment: {
      select: { id: true; appointmentDate: true; timeLabel: true; doctorId: true };
    };
    permissions: {
      where: { isActive: true };
      select: { id: true; doctorId: true; expiresAt: true; scope: true };
    };
  };
}>;

const FULL_RECORD_INCLUDE = {
  uploadedBy: { select: { id: true, fullName: true, role: true } },
  doctor: {
    select: {
      id: true,
      fullName: true,
      doctorProfile: { select: { specialization: true } },
    },
  },
  appointment: {
    select: { id: true, appointmentDate: true, timeLabel: true, doctorId: true },
  },
  permissions: {
    where: { isActive: true },
    select: { id: true, doctorId: true, expiresAt: true, scope: true },
  },
} satisfies Prisma.MedicalRecordInclude;

function isPermissionCurrentlyValid(perm: {
  isActive?: boolean;
  expiresAt: Date | null;
}): boolean {
  if (perm.isActive === false) return false;
  if (perm.expiresAt && perm.expiresAt.getTime() <= Date.now()) return false;
  return true;
}

export function serializeMedicalRecord(
  rec: FullRecordRow,
  patientWideShareCount = 0
) {
  const activeDirectShares = rec.permissions.filter((p) => isPermissionCurrentlyValid(p));
  const totalShares = activeDirectShares.length + patientWideShareCount;

  let accessStatus = 'Private (Patient Only)';
  if (rec.uploadedByUserId && rec.uploadedByUserId !== rec.patientId) {
    accessStatus = 'Clinician Authored (Retained)';
  } else if (totalShares > 0) {
    accessStatus = `Shared (${totalShares} active grant${totalShares === 1 ? '' : 's'})`;
  } else if (rec.appointmentId || rec.doctorId) {
    accessStatus = 'Visit-Scoped (Linked Clinician)';
  }

  return {
    id: rec.id,
    patientId: rec.patientId,
    uploadedByUserId: rec.uploadedByUserId,
    uploadedByName: rec.uploadedBy?.fullName ?? 'Patient Upload',
    uploadedByRole: rec.uploadedBy?.role ?? Role.PATIENT,
    title: rec.title,
    category: rec.category,
    fileType: rec.fileType,
    originalFilename: rec.originalFilename ?? `${rec.title}.${rec.fileType.toLowerCase()}`,
    mimeType: rec.mimeType ?? 'application/pdf',
    fileSize: rec.fileSize,
    description: rec.description,
    summary: rec.summary,
    doctorId: rec.doctorId,
    doctorName: rec.doctor?.fullName ?? null,
    doctorSpecialization: rec.doctor?.doctorProfile?.specialization ?? null,
    appointmentId: rec.appointmentId,
    appointmentDate: rec.appointment?.appointmentDate.toISOString() ?? null,
    appointmentTimeLabel: rec.appointment?.timeLabel ?? null,
    accessStatus,
    sharedWithCount: totalShares,
    canPatientDelete: !rec.uploadedByUserId || rec.uploadedByUserId === rec.patientId,
    uploadedAt: rec.uploadedAt.toISOString(),
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

export async function uploadPatientMedicalRecord(
  patientId: string,
  input: z.infer<typeof uploadRecordMetadataSchema>,
  file: Express.Multer.File | undefined,
  req?: Request
) {
  if (!file) {
    throw new AppError(400, 'Please select a document file to upload.', 'FILE_REQUIRED');
  }

  const validated = validateUploadedMedicalFile(file);
  const links = await validateOptionalDoctorAndAppointment({
    patientId,
    doctorId: input.doctorId,
    appointmentId: input.appointmentId,
  });

  const resolvedTitle =
    input.title.trim().length > 0
      ? input.title.trim()
      : defaultTitleFromFilename(validated.sanitizedFilename);

  const { storageKey } = await privateStorage.saveFile(file.buffer);

  try {
    const created = await prisma.medicalRecord.create({
      data: {
        patientId,
        uploadedByUserId: patientId,
        doctorId: links.doctorId,
        appointmentId: links.appointmentId,
        title: resolvedTitle,
        category: input.category,
        fileType: validated.fileTypeLabel,
        description: input.description.trim() || null,
        summary: input.description.trim() || null,
        storageKey,
        originalFilename: validated.sanitizedFilename,
        mimeType: validated.mimeType,
        fileSize: validated.fileSize,
        sha256Hash: validated.sha256Hash,
      },
      include: FULL_RECORD_INCLUDE,
    });

    await recordAuditLog(
      'MEDICAL_RECORD_UPLOADED',
      getAuditCtx(patientId, links.doctorId, req),
      {
        recordId: created.id,
        category: created.category,
        mimeType: created.mimeType,
        fileSize: created.fileSize,
      }
    );

    return serializeMedicalRecord(created);
  } catch (err) {
    await privateStorage.deleteFile(storageKey);
    throw err;
  }
}

export async function listPatientMedicalRecords(
  patientId: string,
  query: z.infer<typeof listPatientRecordsQuerySchema>
) {
  const where: Prisma.MedicalRecordWhereInput = {
    patientId,
    deletedAt: null,
  };

  if (query.category !== 'ALL') {
    where.category = query.category;
  }
  if (query.doctorId) {
    where.doctorId = query.doctorId;
  }
  if (query.appointmentId) {
    where.appointmentId = query.appointmentId;
  }
  if (query.fromDate || query.toDate) {
    where.uploadedAt = {};
    if (query.fromDate) {
      where.uploadedAt.gte = new Date(`${query.fromDate}T00:00:00.000Z`);
    }
    if (query.toDate) {
      where.uploadedAt.lte = new Date(`${query.toDate}T23:59:59.999Z`);
    }
  }
  if (query.q) {
    const upperQ = query.q.toUpperCase();
    const matchingCategories = Object.values(MedicalRecordCategory).filter((cat) =>
      cat.includes(upperQ)
    );
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
      { originalFilename: { contains: query.q, mode: 'insensitive' } },
      ...(matchingCategories.length > 0
        ? [{ category: { in: matchingCategories } }]
        : []),
    ];
  }

  const orderBy: Prisma.MedicalRecordOrderByWithRelationInput =
    query.sortBy === 'oldest'
      ? { uploadedAt: 'asc' }
      : query.sortBy === 'name'
        ? { title: 'asc' }
        : { uploadedAt: 'desc' };

  const skip = (query.page - 1) * query.limit;

  const [
    total,
    records,
    allPatientRecordsMeta,
    patientWidePermissions,
    patientAppointments,
  ] = await Promise.all([
    prisma.medicalRecord.count({ where }),
    prisma.medicalRecord.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
      include: FULL_RECORD_INCLUDE,
    }),
    prisma.medicalRecord.findMany({
      where: { patientId, deletedAt: null },
      select: {
        id: true,
        category: true,
        fileSize: true,
        permissions: {
          where: { isActive: true },
          select: { id: true, expiresAt: true },
        },
      },
    }),
    prisma.recordAccessPermission.findMany({
      where: { patientId, recordId: null, isActive: true },
      select: { id: true, expiresAt: true },
    }),
    prisma.appointment.findMany({
      where: { patientId },
      orderBy: { appointmentDate: 'desc' },
      select: {
        id: true,
        doctorId: true,
        doctorName: true,
        specialization: true,
        appointmentDate: true,
        timeLabel: true,
        status: true,
      },
    }),
  ]);

  const validPatientWideShareCount = patientWidePermissions.filter((p) =>
    isPermissionCurrentlyValid(p)
  ).length;

  const categoriesBreakdown: Record<string, number> = {};
  let totalBytes = 0;
  let sharedRecordsCount = 0;

  for (const item of allPatientRecordsMeta) {
    totalBytes += item.fileSize;
    categoriesBreakdown[item.category] = (categoriesBreakdown[item.category] ?? 0) + 1;
    const hasSpecificShare = item.permissions.some((p) => isPermissionCurrentlyValid(p));
    if (hasSpecificShare || validPatientWideShareCount > 0) {
      sharedRecordsCount += 1;
    }
  }

  const uniqueDoctorsMap = new Map<string, { doctorId: string; fullName: string; specialization: string }>();
  for (const apt of patientAppointments) {
    if (apt.doctorId && !uniqueDoctorsMap.has(apt.doctorId)) {
      uniqueDoctorsMap.set(apt.doctorId, {
        doctorId: apt.doctorId,
        fullName: apt.doctorName,
        specialization: apt.specialization,
      });
    }
  }

  return {
    records: records.map((r) => serializeMedicalRecord(r, validPatientWideShareCount)),
    stats: {
      totalRecords: allPatientRecordsMeta.length,
      totalBytes,
      sharedRecordsCount,
      activeDoctorGrantsCount:
        validPatientWideShareCount +
        allPatientRecordsMeta.reduce(
          (sum, r) =>
            sum + r.permissions.filter((p) => isPermissionCurrentlyValid(p)).length,
          0
        ),
      categoriesBreakdown,
    },
    associatedDoctors: Array.from(uniqueDoctorsMap.values()),
    associatedAppointments: patientAppointments.map((apt) => ({
      id: apt.id,
      doctorId: apt.doctorId,
      doctorName: apt.doctorName,
      specialization: apt.specialization,
      appointmentDate: apt.appointmentDate.toISOString(),
      timeLabel: apt.timeLabel,
      status: apt.status,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPatientMedicalRecordById(patientId: string, recordId: string) {
  const rec = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    include: FULL_RECORD_INCLUDE,
  });

  if (!rec || rec.patientId !== patientId || rec.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  const patientWideCount = await prisma.recordAccessPermission.count({
    where: {
      patientId,
      recordId: null,
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  return serializeMedicalRecord(rec, patientWideCount);
}

export async function updatePatientMedicalRecordMetadata(
  patientId: string,
  recordId: string,
  input: z.infer<typeof updateRecordMetadataSchema>,
  req?: Request
) {
  const existing = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    select: { id: true, patientId: true, deletedAt: true, doctorId: true, appointmentId: true },
  });

  if (!existing || existing.patientId !== patientId || existing.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  const nextDoctorId =
    input.doctorId !== undefined ? input.doctorId : existing.doctorId;
  const nextAppointmentId =
    input.appointmentId !== undefined ? input.appointmentId : existing.appointmentId;

  const links = await validateOptionalDoctorAndAppointment({
    patientId,
    doctorId: nextDoctorId,
    appointmentId: nextAppointmentId,
  });

  const updated = await prisma.medicalRecord.update({
    where: { id: recordId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.description !== undefined
        ? {
            description: input.description,
            summary: input.description,
          }
        : {}),
      doctorId: links.doctorId,
      appointmentId: links.appointmentId,
    },
    include: FULL_RECORD_INCLUDE,
  });

  await recordAuditLog(
    'MEDICAL_RECORD_METADATA_UPDATED',
    getAuditCtx(patientId, links.doctorId, req),
    { recordId: updated.id, category: updated.category }
  );

  return serializeMedicalRecord(updated);
}

export async function downloadPatientMedicalRecordFile(
  patientId: string,
  recordId: string,
  disposition: 'inline' | 'attachment',
  req?: Request
) {
  const rec = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    select: {
      id: true,
      patientId: true,
      deletedAt: true,
      storageKey: true,
      mimeType: true,
      originalFilename: true,
      title: true,
      fileType: true,
    },
  });

  if (!rec || rec.patientId !== patientId || rec.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  if (!rec.storageKey) {
    throw new AppError(
      404,
      'No binary document is attached to this record.',
      'RECORD_FILE_MISSING'
    );
  }

  const buffer = await privateStorage.readFile(rec.storageKey);

  await recordAuditLog(
    disposition === 'inline' ? 'MEDICAL_RECORD_VIEWED' : 'MEDICAL_RECORD_DOWNLOADED',
    getAuditCtx(patientId, null, req),
    { recordId: rec.id, disposition }
  );

  return {
    buffer,
    mimeType: rec.mimeType || 'application/octet-stream',
    filename: rec.originalFilename || `${rec.title}.${rec.fileType.toLowerCase()}`,
  };
}

export async function deletePatientMedicalRecord(
  patientId: string,
  recordId: string,
  req?: Request
) {
  const rec = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    select: {
      id: true,
      patientId: true,
      uploadedByUserId: true,
      storageKey: true,
      deletedAt: true,
      title: true,
    },
  });

  if (!rec || rec.patientId !== patientId || rec.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  // Healthcare retention rule: clinician-authored documents cannot be deleted unilaterally by patient
  if (rec.uploadedByUserId && rec.uploadedByUserId !== patientId) {
    throw new AppError(
      403,
      'Clinician-authored consultation records are retained under medical compliance policy and cannot be deleted.',
      'RETENTION_POLICY_PROTECTED'
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.medicalRecord.update({
      where: { id: recordId },
      data: {
        deletedAt: new Date(),
        deletedByUserId: patientId,
      },
    });

    await tx.recordAccessPermission.updateMany({
      where: { recordId, isActive: true },
      data: { isActive: false, revokedAt: new Date() },
    });
  });

  if (rec.storageKey) {
    await privateStorage.deleteFile(rec.storageKey);
  }

  await recordAuditLog('MEDICAL_RECORD_DELETED', getAuditCtx(patientId, null, req), {
    recordId: rec.id,
    title: rec.title,
    filePurgedFromStorage: Boolean(rec.storageKey),
  });

  return {
    deletedRecordId: rec.id,
    message:
      'Medical record removed from your active vault and stored file deleted; audit log preserved for compliance.',
  };
}

export async function listPatientRecordPermissions(patientId: string) {
  const [permissions, verifiedDoctors] = await Promise.all([
    prisma.recordAccessPermission.findMany({
      where: { patientId },
      orderBy: [{ isActive: 'desc' }, { grantedAt: 'desc' }],
      include: {
        doctor: {
          select: {
            id: true,
            fullName: true,
            doctorProfile: { select: { specialization: true, clinicName: true } },
          },
        },
        record: {
          select: { id: true, title: true, category: true, deletedAt: true },
        },
      },
    }),
    prisma.doctorProfile.findMany({
      where: {
        verificationStatus: DoctorVerificationStatus.VERIFIED,
        deletionRequestedAt: null,
        user: {
          role: Role.DOCTOR,
          accountStatus: AccountStatus.ACTIVE,
          emailVerified: true,
          phoneVerified: true,
        },
      },
      include: {
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { user: { fullName: 'asc' } },
    }),
  ]);

  return {
    permissions: permissions
      .filter((p) => !p.record || p.record.deletedAt === null)
      .map((p) => ({
        id: p.id,
        patientId: p.patientId,
        doctorId: p.doctorId,
        doctorName: p.doctor.fullName,
        doctorSpecialization: p.doctor.doctorProfile?.specialization ?? 'Clinician',
        clinicName: p.doctor.doctorProfile?.clinicName ?? null,
        recordId: p.recordId,
        recordTitle: p.record?.title ?? 'All Medical Records',
        recordCategory: p.record?.category ?? null,
        appointmentId: p.appointmentId,
        scope: p.scope,
        isActive: p.isActive && isPermissionCurrentlyValid(p),
        grantedAt: p.grantedAt.toISOString(),
        expiresAt: p.expiresAt?.toISOString() ?? null,
        revokedAt: p.revokedAt?.toISOString() ?? null,
        notes: p.notes,
      })),
    eligibleDoctors: verifiedDoctors.map((d) => ({
      doctorId: d.user.id,
      fullName: d.user.fullName,
      specialization: d.specialization,
      clinicName: d.clinicName,
    })),
  };
}

export async function grantPatientRecordPermission(
  patientId: string,
  input: z.infer<typeof createRecordPermissionSchema>,
  req?: Request
) {
  const doctor = await prisma.user.findUnique({
    where: { id: input.doctorId },
    include: { doctorProfile: true },
  });

  if (
    !doctor ||
    doctor.role !== Role.DOCTOR ||
    doctor.accountStatus !== AccountStatus.ACTIVE ||
    doctor.doctorProfile?.verificationStatus !== DoctorVerificationStatus.VERIFIED
  ) {
    throw new AppError(
      400,
      'Permissions can only be granted to verified and active MediSmart AI doctors.',
      'INVALID_DOCTOR_RECIPIENT'
    );
  }

  let recordTitle = 'All Medical Records';
  if (input.recordId) {
    const rec = await prisma.medicalRecord.findUnique({
      where: { id: input.recordId },
      select: { id: true, patientId: true, deletedAt: true, title: true },
    });
    if (!rec || rec.patientId !== patientId || rec.deletedAt !== null) {
      throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
    }
    recordTitle = rec.title;
  }

  if (input.appointmentId) {
    const apt = await prisma.appointment.findUnique({
      where: { id: input.appointmentId },
      select: { id: true, patientId: true, doctorId: true },
    });
    if (!apt || apt.patientId !== patientId || apt.doctorId !== input.doctorId) {
      throw new AppError(
        400,
        'Selected appointment does not connect this patient and doctor.',
        'INVALID_APPOINTMENT_LINK'
      );
    }
  }

  const expiresAtDate = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAtDate && expiresAtDate.getTime() <= Date.now()) {
    throw new AppError(
      400,
      'Permission expiration timestamp must be in the future.',
      'INVALID_EXPIRATION_DATE'
    );
  }

  const existing = await prisma.recordAccessPermission.findFirst({
    where: {
      patientId,
      doctorId: input.doctorId,
      recordId: input.recordId ?? null,
      isActive: true,
    },
  });

  const saved = existing
    ? await prisma.recordAccessPermission.update({
        where: { id: existing.id },
        data: {
          scope: input.scope,
          expiresAt: expiresAtDate,
          appointmentId: input.appointmentId ?? existing.appointmentId,
          notes: input.notes ?? existing.notes,
        },
      })
    : await prisma.recordAccessPermission.create({
        data: {
          patientId,
          doctorId: input.doctorId,
          recordId: input.recordId ?? null,
          appointmentId: input.appointmentId ?? null,
          scope: input.scope,
          isActive: true,
          expiresAt: expiresAtDate,
          notes: input.notes ?? null,
        },
      });

  if (doctor.doctorProfile.appointmentNotificationsEnabled) {
    const patient = await prisma.user.findUnique({
      where: { id: patientId },
      select: { fullName: true },
    });
    await prisma.doctorNotification.create({
      data: {
        userId: doctor.id,
        type: NotificationType.GENERAL,
        title: 'Patient medical record access granted',
        message: `${patient?.fullName ?? 'A patient'} granted you ${input.scope} access to "${recordTitle}".`,
      },
    });
  }

  await recordAuditLog(
    'RECORD_PERMISSION_GRANTED',
    getAuditCtx(patientId, input.doctorId, req),
    {
      permissionId: saved.id,
      recordId: saved.recordId,
      scope: saved.scope,
    }
  );

  return saved;
}

export async function updatePatientRecordPermission(
  patientId: string,
  permissionId: string,
  input: z.infer<typeof updateRecordPermissionSchema>,
  req?: Request
) {
  const existing = await prisma.recordAccessPermission.findUnique({
    where: { id: permissionId },
  });

  if (!existing || existing.patientId !== patientId) {
    throw new AppError(404, 'Record access permission not found.', 'PERMISSION_NOT_FOUND');
  }

  let nextExpiresAt = existing.expiresAt;
  if (input.expiresAt !== undefined) {
    if (!input.expiresAt) {
      nextExpiresAt = null;
    } else {
      nextExpiresAt = new Date(input.expiresAt);
      if (nextExpiresAt.getTime() <= Date.now()) {
        throw new AppError(
          400,
          'Expiration date must be in the future.',
          'INVALID_EXPIRATION_DATE'
        );
      }
    }
  }

  const nextActive = input.isActive !== undefined ? input.isActive : existing.isActive;
  const updated = await prisma.recordAccessPermission.update({
    where: { id: permissionId },
    data: {
      ...(input.scope !== undefined ? { scope: input.scope } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      expiresAt: nextExpiresAt,
      isActive: nextActive,
      revokedAt: nextActive ? null : new Date(),
    },
  });

  await recordAuditLog(
    nextActive ? 'RECORD_PERMISSION_UPDATED' : 'RECORD_PERMISSION_REVOKED',
    getAuditCtx(patientId, existing.doctorId, req),
    { permissionId: updated.id, scope: updated.scope, isActive: updated.isActive }
  );

  return updated;
}

export async function revokePatientRecordPermission(
  patientId: string,
  permissionId: string,
  req?: Request
) {
  const existing = await prisma.recordAccessPermission.findUnique({
    where: { id: permissionId },
  });

  if (!existing || existing.patientId !== patientId) {
    throw new AppError(404, 'Record access permission not found.', 'PERMISSION_NOT_FOUND');
  }

  const revoked = await prisma.recordAccessPermission.update({
    where: { id: permissionId },
    data: {
      isActive: false,
      revokedAt: new Date(),
    },
  });

  await prisma.doctorNotification.create({
    data: {
      userId: existing.doctorId,
      type: NotificationType.GENERAL,
      title: 'Medical record access revoked',
      message: 'A patient revoked your document sharing permission.',
    },
  });

  await recordAuditLog(
    'RECORD_PERMISSION_REVOKED',
    getAuditCtx(patientId, existing.doctorId, req),
    { permissionId: revoked.id, recordId: revoked.recordId }
  );

  return { revokedPermissionId: revoked.id, message: 'Access permission revoked.' };
}

async function getDoctorPatientRelationshipContext(doctorId: string, patientId: string) {
  const now = new Date();
  const [appointments, consultations, permissions] = await Promise.all([
    prisma.appointment.findMany({
      where: { doctorId, patientId },
      select: { id: true, status: true, appointmentDate: true, timeLabel: true },
    }),
    prisma.consultationNote.findFirst({
      where: { doctorId, patientId },
      select: { id: true },
    }),
    prisma.recordAccessPermission.findMany({
      where: {
        doctorId,
        patientId,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { id: true, recordId: true, scope: true },
    }),
  ]);

  const hasRelationship =
    appointments.length > 0 || Boolean(consultations) || permissions.length > 0;

  return {
    hasRelationship,
    appointments,
    doctorAppointmentIds: new Set(appointments.map((a) => a.id)),
    activePermissions: permissions,
    hasPatientWideRead: permissions.some((p) => p.recordId === null),
    hasUploadConsent:
      appointments.length > 0 ||
      Boolean(consultations) ||
      permissions.some((p) => p.scope === 'READ_AND_UPLOAD'),
  };
}

function canDoctorAccessRecord(
  doctorId: string,
  record: {
    id: string;
    uploadedByUserId: string | null;
    doctorId: string | null;
    appointmentId: string | null;
  },
  ctx: Awaited<ReturnType<typeof getDoctorPatientRelationshipContext>>
): boolean {
  if (!ctx.hasRelationship) return false;
  if (record.uploadedByUserId === doctorId) return true;
  if (record.doctorId === doctorId) return true;
  if (record.appointmentId && ctx.doctorAppointmentIds.has(record.appointmentId)) {
    return true;
  }
  return ctx.activePermissions.some(
    (p) => p.recordId === null || p.recordId === record.id
  );
}

export async function listDoctorPatientRecords(
  doctorId: string,
  patientId: string,
  req?: Request
) {
  const patient = await prisma.user.findUnique({
    where: { id: patientId },
    select: { id: true, fullName: true, role: true },
  });
  if (!patient || patient.role !== Role.PATIENT) {
    throw new AppError(404, 'Patient not found.', 'PATIENT_NOT_FOUND');
  }

  const ctx = await getDoctorPatientRelationshipContext(doctorId, patientId);
  if (!ctx.hasRelationship) {
    throw new AppError(
      403,
      'You are not authorized to access medical records for this patient.',
      'FORBIDDEN_PATIENT_RECORDS'
    );
  }

  const allRecords = await prisma.medicalRecord.findMany({
    where: { patientId, deletedAt: null },
    orderBy: { uploadedAt: 'desc' },
    include: FULL_RECORD_INCLUDE,
  });

  const authorized = allRecords.filter((rec) =>
    canDoctorAccessRecord(doctorId, rec, ctx)
  );

  await recordAuditLog(
    'DOCTOR_VIEWED_PATIENT_RECORDS_LIST',
    getAuditCtx(doctorId, patientId, req),
    {
      authorizedCount: authorized.length,
      totalCount: allRecords.length,
    }
  );

  return {
    patient: {
      id: patient.id,
      fullName: patient.fullName,
    },
    records: authorized.map((r) => serializeMedicalRecord(r)),
    authorizationSummary: {
      totalPatientRecordsCount: allRecords.length,
      authorizedCount: authorized.length,
      restrictedCount: allRecords.length - authorized.length,
      hasAllRecordsConsent: ctx.hasPatientWideRead,
      canUploadConsultationDocuments: ctx.hasUploadConsent,
    },
    appointments: ctx.appointments.map((a) => ({
      id: a.id,
      status: a.status,
      appointmentDate: a.appointmentDate.toISOString(),
      timeLabel: a.timeLabel,
    })),
  };
}

export async function getDoctorAuthorizedRecordById(
  doctorId: string,
  recordId: string,
  req?: Request
) {
  const rec = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    include: FULL_RECORD_INCLUDE,
  });

  if (!rec || rec.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  const ctx = await getDoctorPatientRelationshipContext(doctorId, rec.patientId);
  if (!canDoctorAccessRecord(doctorId, rec, ctx)) {
    throw new AppError(
      403,
      'You do not have patient permission or appointment scope to view this document.',
      'FORBIDDEN_MEDICAL_RECORD'
    );
  }

  await recordAuditLog(
    'DOCTOR_ACCESSED_RECORD_METADATA',
    getAuditCtx(doctorId, rec.patientId, req),
    { recordId: rec.id }
  );

  return serializeMedicalRecord(rec);
}

export async function downloadDoctorAuthorizedRecord(
  doctorId: string,
  recordId: string,
  disposition: 'inline' | 'attachment',
  req?: Request
) {
  const rec = await prisma.medicalRecord.findUnique({
    where: { id: recordId },
    select: {
      id: true,
      patientId: true,
      uploadedByUserId: true,
      doctorId: true,
      appointmentId: true,
      deletedAt: true,
      storageKey: true,
      mimeType: true,
      originalFilename: true,
      title: true,
      fileType: true,
    },
  });

  if (!rec || rec.deletedAt !== null) {
    throw new AppError(404, 'Medical record not found.', 'MEDICAL_RECORD_NOT_FOUND');
  }

  const ctx = await getDoctorPatientRelationshipContext(doctorId, rec.patientId);
  if (!canDoctorAccessRecord(doctorId, rec, ctx)) {
    throw new AppError(
      403,
      'You do not have patient permission or appointment scope to access this document.',
      'FORBIDDEN_MEDICAL_RECORD'
    );
  }

  if (!rec.storageKey) {
    throw new AppError(
      404,
      'No binary document is attached to this record.',
      'RECORD_FILE_MISSING'
    );
  }

  const buffer = await privateStorage.readFile(rec.storageKey);

  await recordAuditLog(
    disposition === 'inline'
      ? 'DOCTOR_VIEWED_MEDICAL_RECORD'
      : 'DOCTOR_DOWNLOADED_MEDICAL_RECORD',
    getAuditCtx(doctorId, rec.patientId, req),
    { recordId: rec.id, disposition }
  );

  return {
    buffer,
    mimeType: rec.mimeType || 'application/octet-stream',
    filename: rec.originalFilename || `${rec.title}.${rec.fileType.toLowerCase()}`,
  };
}

export async function uploadDoctorConsultationDocument(
  doctorId: string,
  patientId: string,
  input: z.infer<typeof uploadRecordMetadataSchema>,
  file: Express.Multer.File | undefined,
  req?: Request
) {
  if (!file) {
    throw new AppError(400, 'Please select a document file to upload.', 'FILE_REQUIRED');
  }

  const patient = await prisma.user.findUnique({
    where: { id: patientId },
    include: { patientProfile: true },
  });
  if (!patient || patient.role !== Role.PATIENT) {
    throw new AppError(404, 'Patient not found.', 'PATIENT_NOT_FOUND');
  }

  const ctx = await getDoctorPatientRelationshipContext(doctorId, patientId);
  if (!ctx.hasRelationship || !ctx.hasUploadConsent) {
    throw new AppError(
      403,
      'You must have an authorized clinical relationship or upload consent to add documents for this patient.',
      'FORBIDDEN_RECORD_UPLOAD'
    );
  }

  let appointmentId: string | null = null;
  if (input.appointmentId) {
    if (!ctx.doctorAppointmentIds.has(input.appointmentId)) {
      throw new AppError(
        400,
        'Associated appointment does not belong to you and this patient.',
        'INVALID_APPOINTMENT_LINK'
      );
    }
    appointmentId = input.appointmentId;
  }

  const validated = validateUploadedMedicalFile(file);
  const resolvedTitle =
    input.title.trim().length > 0
      ? input.title.trim()
      : defaultTitleFromFilename(validated.sanitizedFilename);

  const { storageKey } = await privateStorage.saveFile(file.buffer);

  try {
    const doctorUser = await prisma.user.findUnique({
      where: { id: doctorId },
      select: { fullName: true },
    });

    const created = await prisma.medicalRecord.create({
      data: {
        patientId,
        uploadedByUserId: doctorId,
        doctorId,
        appointmentId,
        title: resolvedTitle,
        category: input.category,
        fileType: validated.fileTypeLabel,
        description: input.description.trim() || null,
        summary: input.description.trim() || null,
        storageKey,
        originalFilename: validated.sanitizedFilename,
        mimeType: validated.mimeType,
        fileSize: validated.fileSize,
        sha256Hash: validated.sha256Hash,
      },
      include: FULL_RECORD_INCLUDE,
    });

    if (patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await prisma.patientNotification.create({
        data: {
          userId: patientId,
          type: NotificationType.GENERAL,
          title: 'New clinician medical document uploaded',
          message: `${doctorUser?.fullName ?? 'Your doctor'} uploaded "${resolvedTitle}" to your Medical Records.`,
        },
      });
    }

    await recordAuditLog(
      'DOCTOR_UPLOADED_MEDICAL_RECORD',
      getAuditCtx(doctorId, patientId, req),
      {
        recordId: created.id,
        category: created.category,
        fileSize: created.fileSize,
      }
    );

    return serializeMedicalRecord(created);
  } catch (err) {
    await privateStorage.deleteFile(storageKey);
    throw err;
  }
}

export async function getAdminRecordsOverview() {
  const now = new Date();
  const [
    activeCount,
    deletedCount,
    activeAggregate,
    byCategory,
    byMimeType,
    activePermissionsCount,
    recentRecordAuditEvents,
  ] = await Promise.all([
    prisma.medicalRecord.count({ where: { deletedAt: null } }),
    prisma.medicalRecord.count({ where: { deletedAt: { not: null } } }),
    prisma.medicalRecord.aggregate({
      where: { deletedAt: null },
      _sum: { fileSize: true },
    }),
    prisma.medicalRecord.groupBy({
      by: ['category'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.medicalRecord.groupBy({
      by: ['fileType'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.recordAccessPermission.count({
      where: {
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    prisma.auditLog.count({
      where: {
        action: {
          in: [
            'MEDICAL_RECORD_UPLOADED',
            'DOCTOR_UPLOADED_MEDICAL_RECORD',
            'MEDICAL_RECORD_DELETED',
            'RECORD_PERMISSION_GRANTED',
            'RECORD_PERMISSION_REVOKED',
          ],
        },
      },
    }),
  ]);

  return {
    privacyNotice:
      'Administrative view reports aggregate storage and governance counts only. Patient medical document contents and filenames are never exposed.',
    totals: {
      activeRecordsCount: activeCount,
      deletedRecordsCount: deletedCount,
      totalStorageBytes: activeAggregate._sum.fileSize ?? 0,
      activeSharingPermissionsCount: activePermissionsCount,
      auditedRecordEventsCount: recentRecordAuditEvents,
    },
    categoryDistribution: byCategory.map((row) => ({
      category: row.category,
      count: row._count._all,
    })),
    fileTypeDistribution: byMimeType.map((row) => ({
      fileType: row.fileType,
      count: row._count._all,
    })),
  };
}
