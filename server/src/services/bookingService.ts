import type { Request } from 'express';
import {
  AccountStatus,
  AppointmentStatus,
  DoctorVerificationStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { recordAuditLog } from './auditService.js';
import {
  addDaysYyyyMmDd,
  computeDoctorSlotsForDate,
  getAllowedConsultationTypes,
  getDayName,
  getTodayDateStrInTimeZone,
  normalizeConsultationType,
  parseTimeMinutes,
  resolveAppointmentWindow,
  zonedDateTimeToUtc,
} from './availabilityService.js';
import { AppError } from '../utils/httpError.js';
import type {
  cancelAppointmentSchema,
  createAppointmentSchema,
  doctorDiscoveryQuerySchema,
  doctorRejectOrCancelSchema,
  rescheduleAppointmentSchema,
} from '../validation/bookingSchemas.js';

function getAuditCtx(actorId: string, targetUserId: string | null, req?: Request) {
  return {
    userId: actorId,
    targetUserId,
    eventType: 'ACCOUNT' as const,
    ipAddress: req?.ip ?? null,
    userAgent: req?.get('user-agent') ?? null,
  };
}

export function serializeAppointmentDetail(apt: {
  id: string;
  patientId: string;
  doctorId: string | null;
  doctorName: string;
  specialization: string;
  appointmentDate: Date;
  startAt: Date | null;
  endAt: Date | null;
  durationMinutes: number;
  timeLabel: string;
  mode: string;
  consultationType: string;
  status: AppointmentStatus;
  notes: string | null;
  cancelledAt: Date | null;
  cancelledByUserId: string | null;
  cancellationReason: string | null;
  rejectionReason: string | null;
  rescheduledFromId: string | null;
  rescheduledCount: number;
  rescheduleHistory: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  patient?: { id: string; fullName: string };
  doctor?: {
    id: string;
    fullName: string;
    doctorProfile?: {
      clinicName: string | null;
      clinicAddress: string | null;
      timezone: string;
    } | null;
  } | null;
}) {
  const window = resolveAppointmentWindow(apt);
  return {
    id: apt.id,
    patientId: apt.patientId,
    patientName: apt.patient?.fullName ?? null,
    doctorId: apt.doctorId,
    doctorName: apt.doctorName,
    specialization: apt.specialization,
    clinicName: apt.doctor?.doctorProfile?.clinicName ?? null,
    clinicAddress: apt.doctor?.doctorProfile?.clinicAddress ?? null,
    timezone: apt.doctor?.doctorProfile?.timezone ?? 'UTC',
    appointmentDate: apt.appointmentDate.toISOString(),
    startAt: window.startAt.toISOString(),
    endAt: window.endAt.toISOString(),
    durationMinutes: apt.durationMinutes,
    timeLabel: apt.timeLabel,
    mode: apt.mode,
    consultationType: apt.consultationType,
    status: apt.status,
    notes: apt.notes,
    cancelledAt: apt.cancelledAt?.toISOString() ?? null,
    cancelledByUserId: apt.cancelledByUserId,
    cancellationReason: apt.cancellationReason,
    rejectionReason: apt.rejectionReason,
    rescheduledFromId: apt.rescheduledFromId,
    rescheduledCount: apt.rescheduledCount,
    rescheduleHistory: apt.rescheduleHistory,
    createdAt: apt.createdAt.toISOString(),
    updatedAt: apt.updatedAt.toISOString(),
  };
}

export async function listVerifiedDoctors(query: z.infer<typeof doctorDiscoveryQuerySchema>) {
  const doctors = await prisma.doctorProfile.findMany({
    where: {
      verificationStatus: DoctorVerificationStatus.VERIFIED,
      deletionRequestedAt: null,
      user: {
        role: Role.DOCTOR,
        accountStatus: AccountStatus.ACTIVE,
        emailVerified: true,
        phoneVerified: true,
      },
      ...(query.minExperience > 0 ? { experience: { gte: query.minExperience } } : {}),
      ...(query.specialization && query.specialization !== 'ALL'
        ? { specialization: { equals: query.specialization, mode: 'insensitive' } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
              { specialization: { contains: query.q, mode: 'insensitive' } },
              { qualification: { contains: query.q, mode: 'insensitive' } },
              { clinicName: { contains: query.q, mode: 'insensitive' } },
              { clinicAddress: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
        },
      },
      availability: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      },
      availabilityOverrides: true,
    },
  });

  const now = new Date();
  const activeDoctorsAppointments = await prisma.appointment.findMany({
    where: {
      doctorId: { in: doctors.map((d) => d.userId) },
      status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
      OR: [{ startAt: { gte: now } }, { startAt: null, appointmentDate: { gte: now } }],
    },
    select: {
      doctorId: true,
      appointmentDate: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
    },
  });

  const allSpecializationsSet = new Set<string>();
  const verifiedAllSpecializations = await prisma.doctorProfile.findMany({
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
    select: { specialization: true },
  });
  for (const row of verifiedAllSpecializations) {
    allSpecializationsSet.add(row.specialization);
  }

  const enriched = doctors.map((dp) => {
    const timezone = dp.timezone || 'UTC';
    const todayStr = getTodayDateStrInTimeZone(timezone, now);
    const doctorBookings = activeDoctorsAppointments
      .filter((b) => b.doctorId === dp.userId)
      .map((b) => resolveAppointmentWindow(b));

    const supportedModes = Array.from(
      new Set(dp.availability.map((a) => a.consultationMode))
    );

    let nextAvailableDate: string | null = null;
    let nextAvailableTimeLabel: string | null = null;
    let nextAvailableStartAt: string | null = null;
    let hasSlotsToday = false;
    let hasSlotsThisWeek = false;

    for (let offset = 0; offset < 7; offset++) {
      const checkDate = addDaysYyyyMmDd(todayStr, offset);
      const overrideUnavailable = dp.availabilityOverrides.some(
        (o) => o.date === checkDate && o.isUnavailable
      );
      if (overrideUnavailable) continue;

      const customOverrides = dp.availabilityOverrides.filter(
        (o) => o.date === checkDate && !o.isUnavailable && o.startTime && o.endTime
      );
      const dayOfWeek = new Date(
        Date.UTC(
          Number(checkDate.slice(0, 4)),
          Number(checkDate.slice(5, 7)) - 1,
          Number(checkDate.slice(8, 10))
        )
      ).getUTCDay();

      const windows =
        customOverrides.length > 0
          ? customOverrides.map((o) => ({
              startMin: parseTimeMinutes(o.startTime!),
              endMin: parseTimeMinutes(o.endTime!),
              consultationMode: o.consultationMode || 'Video & In-Person',
            }))
          : dp.availability
              .filter((a) => a.dayOfWeek === dayOfWeek)
              .map((a) => ({
                startMin: parseTimeMinutes(a.startTime),
                endMin: parseTimeMinutes(a.endTime),
                consultationMode: a.consultationMode,
              }));

      const dur = dp.slotDurationMinutes || 30;
      const step = dur + (dp.bufferMinutes || 0);

      for (const win of windows) {
        for (let cursor = win.startMin; cursor + dur <= win.endMin; cursor += step) {
          const hh = String(Math.floor(cursor / 60)).padStart(2, '0');
          const mm = String(cursor % 60).padStart(2, '0');
          const startAt = zonedDateTimeToUtc(checkDate, `${hh}:${mm}`, timezone);
          if (startAt.getTime() <= now.getTime()) continue;
          const endAt = new Date(startAt.getTime() + dur * 60_000);
          const overlaps = doctorBookings.some(
            (br) =>
              br.startAt.getTime() < endAt.getTime() &&
              br.endAt.getTime() > startAt.getTime()
          );
          if (overlaps) continue;

          if (offset === 0) hasSlotsToday = true;
          hasSlotsThisWeek = true;
          if (!nextAvailableDate) {
            nextAvailableDate = checkDate;
            nextAvailableStartAt = startAt.toISOString();
            const h12Start = `${((Math.floor(cursor / 60) % 12) || 12)
              .toString()
              .padStart(2, '0')}:${mm} ${Math.floor(cursor / 60) >= 12 ? 'PM' : 'AM'}`;
            nextAvailableTimeLabel = h12Start;
          }
          break;
        }
        if (nextAvailableDate && offset > 0) break;
      }
      if (nextAvailableDate && offset > 0) break;
    }

    const availableDays = Array.from(
      new Set(dp.availability.map((a) => getDayName(a.dayOfWeek)))
    );

    return {
      doctorId: dp.userId,
      fullName: dp.user.fullName,
      specialization: dp.specialization,
      qualification: dp.qualification,
      experience: dp.experience,
      clinicName: dp.clinicName,
      clinicAddress: dp.clinicAddress,
      biography: dp.biography,
      consultationInfo: dp.consultationInfo,
      profilePhotoUrl: dp.profilePhotoUrl,
      slotDurationMinutes: dp.slotDurationMinutes,
      bufferMinutes: dp.bufferMinutes,
      timezone,
      requiresApproval: dp.requiresApproval,
      verifiedAt: dp.verifiedAt?.toISOString() ?? null,
      supportedModes,
      availableDays,
      hasConfiguredAvailability: dp.availability.length > 0,
      hasSlotsToday,
      hasSlotsThisWeek,
      nextAvailableDate,
      nextAvailableTimeLabel,
      nextAvailableStartAt,
      weeklyAvailability: dp.availability.map((a) => ({
        id: a.id,
        dayOfWeek: a.dayOfWeek,
        dayName: getDayName(a.dayOfWeek),
        startTime: a.startTime,
        endTime: a.endTime,
        consultationMode: a.consultationMode,
      })),
    };
  });

  const filtered = enriched.filter((doc) => {
    if (query.mode !== 'ALL') {
      const supportsRequestedMode = doc.weeklyAvailability.some((slot) => {
        if (query.mode === 'Video & In-Person') {
          return slot.consultationMode === 'Video & In-Person';
        }
        if (query.mode === 'Video Only') {
          return (
            slot.consultationMode === 'Video Only' ||
            slot.consultationMode === 'Video & In-Person'
          );
        }
        return (
          slot.consultationMode === 'In-Person' ||
          slot.consultationMode === 'Video & In-Person'
        );
      });
      if (!supportsRequestedMode) return false;
    }

    if (query.availability === 'TODAY' && !doc.hasSlotsToday) return false;
    if (query.availability === 'THIS_WEEK' && !doc.hasSlotsThisWeek) return false;
    if (query.availability === 'CONFIGURED' && !doc.hasConfiguredAvailability) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (query.sortBy === 'EXPERIENCE_DESC') {
      return b.experience - a.experience || a.fullName.localeCompare(b.fullName);
    }
    if (query.sortBy === 'AVAILABILITY_SOONEST') {
      if (a.nextAvailableStartAt && b.nextAvailableStartAt) {
        return a.nextAvailableStartAt.localeCompare(b.nextAvailableStartAt);
      }
      if (a.nextAvailableStartAt) return -1;
      if (b.nextAvailableStartAt) return 1;
      return a.fullName.localeCompare(b.fullName);
    }
    return a.fullName.localeCompare(b.fullName);
  });

  const total = filtered.length;
  const skip = (query.page - 1) * query.limit;
  const paginated = filtered.slice(skip, skip + query.limit);

  return {
    doctors: paginated,
    specializations: Array.from(allSpecializationsSet).sort((a, b) => a.localeCompare(b)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getVerifiedDoctorPublicProfile(doctorUserId: string) {
  const dp = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          role: true,
          accountStatus: true,
          emailVerified: true,
          phoneVerified: true,
        },
      },
      availability: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      },
      availabilityOverrides: {
        orderBy: { date: 'asc' },
      },
    },
  });

  if (
    !dp ||
    dp.user.role !== Role.DOCTOR ||
    dp.verificationStatus !== DoctorVerificationStatus.VERIFIED ||
    dp.user.accountStatus !== AccountStatus.ACTIVE ||
    !dp.user.emailVerified ||
    !dp.user.phoneVerified ||
    dp.deletionRequestedAt !== null
  ) {
    throw new AppError(404, 'Verified doctor profile not found.', 'DOCTOR_NOT_FOUND');
  }

  const todayStr = getTodayDateStrInTimeZone(dp.timezone || 'UTC');

  return {
    doctorId: dp.userId,
    fullName: dp.user.fullName,
    specialization: dp.specialization,
    qualification: dp.qualification,
    experience: dp.experience,
    clinicName: dp.clinicName,
    clinicAddress: dp.clinicAddress,
    biography: dp.biography,
    consultationInfo: dp.consultationInfo,
    profilePhotoUrl: dp.profilePhotoUrl,
    verificationStatus: dp.verificationStatus,
    verifiedAt: dp.verifiedAt?.toISOString() ?? null,
    slotDurationMinutes: dp.slotDurationMinutes,
    bufferMinutes: dp.bufferMinutes,
    timezone: dp.timezone,
    requiresApproval: dp.requiresApproval,
    supportedModes: Array.from(
      new Set(
        dp.availability.flatMap((a) => getAllowedConsultationTypes(a.consultationMode))
      )
    ),
    weeklyAvailability: dp.availability.map((a) => ({
      id: a.id,
      dayOfWeek: a.dayOfWeek,
      dayName: getDayName(a.dayOfWeek),
      startTime: a.startTime,
      endTime: a.endTime,
      consultationMode: a.consultationMode,
    })),
    upcomingOverrides: dp.availabilityOverrides
      .filter((o) => o.date >= todayStr)
      .map((o) => ({
        date: o.date,
        isUnavailable: o.isUnavailable,
        startTime: o.startTime,
        endTime: o.endTime,
        reason: o.reason,
      })),
  };
}

export async function createPatientAppointment(
  patientUserId: string,
  input: z.infer<typeof createAppointmentSchema>,
  req?: Request
) {
  const requestedType = normalizeConsultationType(input.consultationType);

  const created = await prisma.$transaction(async (tx) => {
    // Serialize bookings/modifications per doctor to eliminate double-booking race conditions
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'doctor-booking:' + input.doctorId}))`;

    const patient = await tx.user.findUnique({
      where: { id: patientUserId },
      include: { patientProfile: true },
    });

    if (!patient || patient.role !== Role.PATIENT || patient.accountStatus !== AccountStatus.ACTIVE) {
      throw new AppError(403, 'Active patient account required to book.', 'PATIENT_REQUIRED');
    }

    const doctor = await tx.user.findUnique({
      where: { id: input.doctorId },
      include: { doctorProfile: true },
    });

    if (
      !doctor ||
      !doctor.doctorProfile ||
      doctor.role !== Role.DOCTOR ||
      doctor.doctorProfile.verificationStatus !== DoctorVerificationStatus.VERIFIED ||
      doctor.accountStatus !== AccountStatus.ACTIVE ||
      !doctor.emailVerified ||
      !doctor.phoneVerified ||
      doctor.doctorProfile.deletionRequestedAt !== null
    ) {
      throw new AppError(
        404,
        'Selected doctor is not verified or unavailable for booking.',
        'DOCTOR_NOT_AVAILABLE'
      );
    }

    const slotResult = await computeDoctorSlotsForDate(
      input.doctorId,
      input.date,
      undefined,
      tx
    );

    if (slotResult.isUnavailable) {
      throw new AppError(
        400,
        slotResult.unavailableReason || 'Doctor is unavailable on this date.',
        'DOCTOR_UNAVAILABLE_ON_DATE'
      );
    }

    const candidateStartAt = zonedDateTimeToUtc(
      input.date,
      input.startTime,
      slotResult.timezone
    );
    const candidateEndAt = new Date(
      candidateStartAt.getTime() + slotResult.slotDurationMinutes * 60_000
    );

    // Check explicit conflict with an existing appointment first so concurrent callers get deterministic 409 Conflict
    const overlappingDoctorAppointment = await tx.appointment.findFirst({
      where: {
        doctorId: input.doctorId,
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
        OR: [
          {
            startAt: { lt: candidateEndAt },
            endAt: { gt: candidateStartAt },
          },
          {
            startAt: null,
            appointmentDate: candidateStartAt,
          },
        ],
      },
      select: { id: true },
    });

    if (overlappingDoctorAppointment) {
      throw new AppError(
        409,
        'This time slot has already been booked. Please select another available slot.',
        'SLOT_ALREADY_BOOKED'
      );
    }

    const matchingSlot = slotResult.slots.find((s) => s.startTime === input.startTime);
    if (!matchingSlot) {
      throw new AppError(
        400,
        'Selected time slot is outside the doctor’s available schedule or is in the past.',
        'SLOT_NOT_AVAILABLE'
      );
    }

    if (!matchingSlot.allowedModes.includes(requestedType)) {
      throw new AppError(
        400,
        `Selected time slot only supports ${matchingSlot.consultationMode}.`,
        'UNSUPPORTED_CONSULTATION_MODE'
      );
    }

    // Prevent patient from double-booking themselves in overlapping time slot
    const overlappingPatientAppointment = await tx.appointment.findFirst({
      where: {
        patientId: patientUserId,
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
        startAt: { lt: candidateEndAt },
        endAt: { gt: candidateStartAt },
      },
      select: { id: true, doctorName: true, timeLabel: true },
    });

    if (overlappingPatientAppointment) {
      throw new AppError(
        409,
        `You already have an appointment with ${overlappingPatientAppointment.doctorName} (${overlappingPatientAppointment.timeLabel}) during this time.`,
        'PATIENT_OVERLAPPING_APPOINTMENT'
      );
    }

    const initialStatus = doctor.doctorProfile.requiresApproval
      ? AppointmentStatus.PENDING
      : AppointmentStatus.UPCOMING;

    const appointment = await tx.appointment.create({
      data: {
        patientId: patientUserId,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        specialization: doctor.doctorProfile.specialization,
        appointmentDate: candidateStartAt,
        startAt: candidateStartAt,
        endAt: candidateEndAt,
        durationMinutes: slotResult.slotDurationMinutes,
        timeLabel: matchingSlot.timeLabel,
        mode: requestedType,
        consultationType: requestedType,
        status: initialStatus,
        notes: input.notes ? input.notes : null,
      },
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
    });

    if (doctor.doctorProfile.appointmentNotificationsEnabled) {
      await tx.doctorNotification.create({
        data: {
          userId: doctor.id,
          type: NotificationType.APPOINTMENT,
          title:
            initialStatus === AppointmentStatus.PENDING
              ? 'New appointment request received'
              : 'New appointment booked',
          message: `${patient.fullName} booked a ${requestedType} appointment for ${input.date} (${matchingSlot.timeLabel}).`,
        },
      });
    }

    if (patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: patientUserId,
          type: NotificationType.APPOINTMENT,
          title:
            initialStatus === AppointmentStatus.PENDING
              ? 'Appointment request submitted'
              : 'Appointment confirmed',
          message:
            initialStatus === AppointmentStatus.PENDING
              ? `Your ${requestedType} request with ${doctor.fullName} on ${input.date} (${matchingSlot.timeLabel}) is awaiting doctor confirmation.`
              : `Your ${requestedType} appointment with ${doctor.fullName} on ${input.date} (${matchingSlot.timeLabel}) is confirmed.`,
        },
      });
    }

    return appointment;
  });

  await recordAuditLog(
    'APPOINTMENT_BOOKED',
    getAuditCtx(patientUserId, input.doctorId, req),
    {
      appointmentId: created.id,
      date: input.date,
      startTime: input.startTime,
      consultationType: requestedType,
      status: created.status,
    }
  );

  return serializeAppointmentDetail(created);
}

export async function getPatientAppointmentById(patientUserId: string, appointmentId: string) {
  const apt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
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
  });

  if (!apt || apt.patientId !== patientUserId) {
    throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
  }

  return serializeAppointmentDetail(apt);
}

export async function cancelPatientAppointment(
  patientUserId: string,
  appointmentId: string,
  input: z.infer<typeof cancelAppointmentSchema>,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
        doctor: {
          select: {
            id: true,
            fullName: true,
            doctorProfile: {
              select: {
                clinicName: true,
                clinicAddress: true,
                timezone: true,
                appointmentNotificationsEnabled: true,
              },
            },
          },
        },
      },
    });

    if (!existing || existing.patientId !== patientUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (existing.status === AppointmentStatus.COMPLETED) {
      throw new AppError(
        400,
        'Completed appointments cannot be cancelled.',
        'CANNOT_CANCEL_COMPLETED_APPOINTMENT'
      );
    }

    if (
      existing.status === AppointmentStatus.CANCELLED ||
      existing.status === AppointmentStatus.REJECTED
    ) {
      throw new AppError(
        409,
        `Appointment is already ${existing.status.toLowerCase()}.`,
        'APPOINTMENT_ALREADY_CLOSED'
      );
    }

    const cancelled = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledByUserId: patientUserId,
        cancellationReason: input.reason,
      },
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
    });

    if (
      existing.doctorId &&
      existing.doctor?.doctorProfile?.appointmentNotificationsEnabled !== false
    ) {
      await tx.doctorNotification.create({
        data: {
          userId: existing.doctorId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment cancelled by patient',
          message: `${existing.patient.fullName} cancelled their appointment (${existing.timeLabel}). Reason: ${input.reason}`,
        },
      });
    }

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: patientUserId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment cancelled',
          message: `Your appointment with ${existing.doctorName} (${existing.timeLabel}) has been cancelled.`,
        },
      });
    }

    return cancelled;
  });

  await recordAuditLog(
    'APPOINTMENT_CANCELLED_BY_PATIENT',
    getAuditCtx(patientUserId, updated.doctorId, req),
    { appointmentId: updated.id, reason: input.reason }
  );

  return serializeAppointmentDetail(updated);
}

export async function reschedulePatientAppointment(
  patientUserId: string,
  appointmentId: string,
  input: z.infer<typeof rescheduleAppointmentSchema>,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
        doctor: {
          select: {
            id: true,
            fullName: true,
            accountStatus: true,
            doctorProfile: true,
          },
        },
      },
    });

    if (!existing || existing.patientId !== patientUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (
      existing.status !== AppointmentStatus.PENDING &&
      existing.status !== AppointmentStatus.UPCOMING
    ) {
      throw new AppError(
        400,
        'Only pending or upcoming appointments can be rescheduled.',
        'CANNOT_RESCHEDULE_APPOINTMENT'
      );
    }

    if (
      !existing.doctorId ||
      !existing.doctor ||
      !existing.doctor.doctorProfile ||
      existing.doctor.doctorProfile.verificationStatus !== DoctorVerificationStatus.VERIFIED ||
      existing.doctor.accountStatus !== AccountStatus.ACTIVE
    ) {
      throw new AppError(
        400,
        'Doctor is no longer available for rescheduling.',
        'DOCTOR_NOT_AVAILABLE'
      );
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'doctor-booking:' + existing.doctorId}))`;

    const requestedType = normalizeConsultationType(
      input.consultationType || existing.consultationType || existing.mode
    );

    const slotResult = await computeDoctorSlotsForDate(
      existing.doctorId,
      input.date,
      undefined,
      tx,
      existing.id
    );

    if (slotResult.isUnavailable) {
      throw new AppError(
        400,
        slotResult.unavailableReason || 'Doctor is unavailable on the selected date.',
        'DOCTOR_UNAVAILABLE_ON_DATE'
      );
    }

    const newStartAt = zonedDateTimeToUtc(
      input.date,
      input.startTime,
      slotResult.timezone
    );
    const newEndAt = new Date(
      newStartAt.getTime() + slotResult.slotDurationMinutes * 60_000
    );

    const oldWindow = resolveAppointmentWindow(existing);
    if (
      newStartAt.getTime() === oldWindow.startAt.getTime() &&
      requestedType === normalizeConsultationType(existing.consultationType || existing.mode)
    ) {
      throw new AppError(
        400,
        'Please select a different date, time slot, or consultation mode.',
        'UNCHANGED_RESCHEDULE_SLOT'
      );
    }

    const overlappingDoctor = await tx.appointment.findFirst({
      where: {
        doctorId: existing.doctorId,
        id: { not: existing.id },
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
        startAt: { lt: newEndAt },
        endAt: { gt: newStartAt },
      },
      select: { id: true },
    });

    if (overlappingDoctor) {
      throw new AppError(
        409,
        'The new time slot has already been booked. Your existing appointment was kept unchanged.',
        'SLOT_ALREADY_BOOKED'
      );
    }

    const matchingSlot = slotResult.slots.find((s) => s.startTime === input.startTime);
    if (!matchingSlot) {
      throw new AppError(
        400,
        'Selected reschedule time slot is unavailable or in the past.',
        'SLOT_NOT_AVAILABLE'
      );
    }

    if (!matchingSlot.allowedModes.includes(requestedType)) {
      throw new AppError(
        400,
        `Selected slot only supports ${matchingSlot.consultationMode}.`,
        'UNSUPPORTED_CONSULTATION_MODE'
      );
    }

    const priorHistory = Array.isArray(existing.rescheduleHistory)
      ? existing.rescheduleHistory
      : [];
    const nextHistory = [
      ...priorHistory,
      {
        fromStartAt: oldWindow.startAt.toISOString(),
        fromTimeLabel: existing.timeLabel,
        toStartAt: newStartAt.toISOString(),
        toTimeLabel: matchingSlot.timeLabel,
        reason: input.reason || 'Patient requested reschedule',
        rescheduledAt: new Date().toISOString(),
        rescheduledByUserId: patientUserId,
      },
    ];

    const nextStatus = existing.doctor.doctorProfile.requiresApproval
      ? AppointmentStatus.PENDING
      : AppointmentStatus.UPCOMING;

    const saved = await tx.appointment.update({
      where: { id: existing.id },
      data: {
        appointmentDate: newStartAt,
        startAt: newStartAt,
        endAt: newEndAt,
        durationMinutes: slotResult.slotDurationMinutes,
        timeLabel: matchingSlot.timeLabel,
        mode: requestedType,
        consultationType: requestedType,
        status: nextStatus,
        rescheduledCount: existing.rescheduledCount + 1,
        rescheduleHistory: nextHistory as Prisma.InputJsonValue,
      },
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
    });

    if (existing.doctor.doctorProfile.appointmentNotificationsEnabled) {
      await tx.doctorNotification.create({
        data: {
          userId: existing.doctorId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment rescheduled by patient',
          message: `${existing.patient.fullName} rescheduled their appointment to ${input.date} (${matchingSlot.timeLabel}).`,
        },
      });
    }

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: patientUserId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment rescheduled',
          message: `Your appointment with ${existing.doctorName} has been moved to ${input.date} (${matchingSlot.timeLabel}).`,
        },
      });
    }

    return saved;
  });

  await recordAuditLog(
    'APPOINTMENT_RESCHEDULED',
    getAuditCtx(patientUserId, updated.doctorId, req),
    {
      appointmentId: updated.id,
      date: input.date,
      startTime: input.startTime,
      rescheduledCount: updated.rescheduledCount,
    }
  );

  return serializeAppointmentDetail(updated);
}

export async function confirmDoctorAppointment(
  doctorUserId: string,
  appointmentId: string,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'doctor-booking:' + doctorUserId}))`;

    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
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
    });

    if (!existing || existing.doctorId !== doctorUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (existing.status !== AppointmentStatus.PENDING) {
      throw new AppError(
        409,
        `Only pending appointments can be confirmed (current status: ${existing.status}).`,
        'INVALID_APPOINTMENT_TRANSITION'
      );
    }

    const window = resolveAppointmentWindow(existing);
    const conflict = await tx.appointment.findFirst({
      where: {
        doctorId: doctorUserId,
        id: { not: existing.id },
        status: AppointmentStatus.UPCOMING,
        startAt: { lt: window.endAt },
        endAt: { gt: window.startAt },
      },
      select: { id: true, timeLabel: true },
    });

    if (conflict) {
      throw new AppError(
        409,
        `Cannot confirm because another appointment (${conflict.timeLabel}) is already confirmed at this time.`,
        'APPOINTMENT_CONFIRMATION_CONFLICT'
      );
    }

    const confirmed = await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.UPCOMING },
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
    });

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: existing.patientId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment confirmed by doctor',
          message: `${existing.doctorName} confirmed your ${existing.consultationType} appointment (${existing.timeLabel}).`,
        },
      });
    }

    return confirmed;
  });

  await recordAuditLog(
    'APPOINTMENT_CONFIRMED_BY_DOCTOR',
    getAuditCtx(doctorUserId, updated.patientId, req),
    { appointmentId: updated.id }
  );

  return serializeAppointmentDetail(updated);
}

export async function rejectDoctorAppointment(
  doctorUserId: string,
  appointmentId: string,
  input: z.infer<typeof doctorRejectOrCancelSchema>,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
      },
    });

    if (!existing || existing.doctorId !== doctorUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (existing.status !== AppointmentStatus.PENDING) {
      throw new AppError(
        409,
        `Only pending appointments can be rejected (current status: ${existing.status}).`,
        'INVALID_APPOINTMENT_TRANSITION'
      );
    }

    const rejected = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.REJECTED,
        rejectionReason: input.reason,
        cancelledAt: new Date(),
        cancelledByUserId: doctorUserId,
      },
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
    });

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: existing.patientId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment request declined',
          message: `${existing.doctorName} declined your request (${existing.timeLabel}). Reason: ${input.reason}`,
        },
      });
    }

    return rejected;
  });

  await recordAuditLog(
    'APPOINTMENT_REJECTED_BY_DOCTOR',
    getAuditCtx(doctorUserId, updated.patientId, req),
    { appointmentId: updated.id, reason: input.reason }
  );

  return serializeAppointmentDetail(updated);
}

export async function cancelDoctorAppointment(
  doctorUserId: string,
  appointmentId: string,
  input: z.infer<typeof doctorRejectOrCancelSchema>,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
      },
    });

    if (!existing || existing.doctorId !== doctorUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (existing.status === AppointmentStatus.COMPLETED) {
      throw new AppError(
        400,
        'Completed appointments cannot be cancelled.',
        'CANNOT_CANCEL_COMPLETED_APPOINTMENT'
      );
    }

    if (
      existing.status === AppointmentStatus.CANCELLED ||
      existing.status === AppointmentStatus.REJECTED
    ) {
      throw new AppError(
        409,
        `Appointment is already ${existing.status.toLowerCase()}.`,
        'APPOINTMENT_ALREADY_CLOSED'
      );
    }

    const cancelled = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: input.reason,
        cancelledAt: new Date(),
        cancelledByUserId: doctorUserId,
      },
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
    });

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: existing.patientId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment cancelled by doctor',
          message: `${existing.doctorName} cancelled your appointment (${existing.timeLabel}). Reason: ${input.reason}`,
        },
      });
    }

    return cancelled;
  });

  await recordAuditLog(
    'APPOINTMENT_CANCELLED_BY_DOCTOR',
    getAuditCtx(doctorUserId, updated.patientId, req),
    { appointmentId: updated.id, reason: input.reason }
  );

  return serializeAppointmentDetail(updated);
}

export async function completeDoctorAppointment(
  doctorUserId: string,
  appointmentId: string,
  req?: Request
) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { select: { id: true, fullName: true, patientProfile: true } },
      },
    });

    if (!existing || existing.doctorId !== doctorUserId) {
      throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    }

    if (existing.status !== AppointmentStatus.UPCOMING) {
      throw new AppError(
        409,
        `Only confirmed upcoming appointments can be marked completed (current status: ${existing.status}).`,
        'INVALID_APPOINTMENT_TRANSITION'
      );
    }

    const completed = await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.COMPLETED },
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
    });

    if (existing.patient.patientProfile?.appointmentNotificationsEnabled !== false) {
      await tx.patientNotification.create({
        data: {
          userId: existing.patientId,
          type: NotificationType.APPOINTMENT,
          title: 'Appointment completed',
          message: `Your appointment with ${existing.doctorName} (${existing.timeLabel}) has been marked as completed.`,
        },
      });
    }

    return completed;
  });

  await recordAuditLog(
    'APPOINTMENT_COMPLETED_BY_DOCTOR',
    getAuditCtx(doctorUserId, updated.patientId, req),
    { appointmentId: updated.id }
  );

  return serializeAppointmentDetail(updated);
}

export async function getAdminAppointmentDetails(appointmentId: string) {
  const apt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: {
      id: true,
      patientId: true,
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
      cancelledAt: true,
      cancelledByUserId: true,
      cancellationReason: true,
      rejectionReason: true,
      rescheduledCount: true,
      createdAt: true,
      updatedAt: true,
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
  });

  if (!apt) {
    throw new AppError(404, 'Appointment not found.', 'APPOINTMENT_NOT_FOUND');
  }

  const window = resolveAppointmentWindow(apt);

  // Operational metadata only — clinical notes / ConsultationNote content omitted for privacy
  return {
    id: apt.id,
    patientId: apt.patientId,
    patientName: apt.patient.fullName,
    doctorId: apt.doctorId,
    doctorName: apt.doctorName,
    specialization: apt.specialization,
    clinicName: apt.doctor?.doctorProfile?.clinicName ?? null,
    clinicAddress: apt.doctor?.doctorProfile?.clinicAddress ?? null,
    timezone: apt.doctor?.doctorProfile?.timezone ?? 'UTC',
    appointmentDate: apt.appointmentDate.toISOString(),
    startAt: window.startAt.toISOString(),
    endAt: window.endAt.toISOString(),
    durationMinutes: apt.durationMinutes,
    timeLabel: apt.timeLabel,
    mode: apt.mode,
    consultationType: apt.consultationType,
    status: apt.status,
    cancelledAt: apt.cancelledAt?.toISOString() ?? null,
    cancelledByUserId: apt.cancelledByUserId,
    cancellationReason: apt.cancellationReason,
    rejectionReason: apt.rejectionReason,
    rescheduledCount: apt.rescheduledCount,
    createdAt: apt.createdAt.toISOString(),
    updatedAt: apt.updatedAt.toISOString(),
  };
}
