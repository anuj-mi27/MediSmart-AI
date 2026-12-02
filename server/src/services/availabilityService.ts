import type { Request } from 'express';
import {
  AccountStatus,
  AppointmentStatus,
  DoctorVerificationStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { recordAuditLog } from './auditService.js';
import { AppError } from '../utils/httpError.js';
import {
  AVAILABILITY_MODES,
  type replaceDoctorAvailabilitySchema,
  type createAvailabilityOverrideSchema,
  type createAvailabilitySlotSchema,
} from '../validation/bookingSchemas.js';
import type { z } from 'zod';

export type AvailabilityMode = (typeof AVAILABILITY_MODES)[number];
export type CanonicalConsultationType = 'Video Consultation' | 'In-Person';

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function getDayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? 'Unknown';
}

export function normalizeConsultationType(input?: string): CanonicalConsultationType {
  if (input === 'In-Person' || input === 'Clinic Visit') {
    return 'In-Person';
  }
  return 'Video Consultation';
}

export function getAllowedConsultationTypes(mode: string): CanonicalConsultationType[] {
  if (mode === 'Video Only') return ['Video Consultation'];
  if (mode === 'In-Person') return ['In-Person'];
  return ['Video Consultation', 'In-Person'];
}

export function isModeCompatible(
  availabilityMode: string,
  requestedType: CanonicalConsultationType
): boolean {
  return getAllowedConsultationTypes(availabilityMode).includes(requestedType);
}

export function parseTimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutesHhMm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatSingleTime12h(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMinutesRangeLabel(startMinutes: number, durationMinutes: number): string {
  return `${formatSingleTime12h(startMinutes)} - ${formatSingleTime12h(startMinutes + durationMinutes)}`;
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDaysYyyyMmDd(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function getZonedDateParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') === 24 ? 0 : get('hour');
  const minute = get('minute');
  const second = get('second');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    minutesFromMidnight: hour * 60 + minute,
  };
}

export function getTodayDateStrInTimeZone(timeZone: string, now = new Date()): string {
  return getZonedDateParts(now, timeZone).dateStr;
}

/**
 * Converts a calendar date ("YYYY-MM-DD") and wall-clock time ("HH:MM")
 * in a specific IANA timezone to the exact UTC Date instant.
 */
export function zonedDateTimeToUtc(dateStr: string, hhmm: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const desiredUtcWall = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const firstParts = getZonedDateParts(new Date(desiredUtcWall), timeZone);
  const firstShownWall = Date.UTC(
    firstParts.year,
    firstParts.month - 1,
    firstParts.day,
    firstParts.hour,
    firstParts.minute,
    firstParts.second,
    0
  );
  const offset1 = firstShownWall - desiredUtcWall;
  const candidate1 = desiredUtcWall - offset1;

  const secondParts = getZonedDateParts(new Date(candidate1), timeZone);
  const secondShownWall = Date.UTC(
    secondParts.year,
    secondParts.month - 1,
    secondParts.day,
    secondParts.hour,
    secondParts.minute,
    secondParts.second,
    0
  );
  const offset2 = secondShownWall - candidate1;
  return new Date(desiredUtcWall - offset2);
}

export interface SlotRangeInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  consultationMode: AvailabilityMode;
  isActive: boolean;
}

export function validateWeeklySlots(slots: SlotRangeInput[]): void {
  const byDay = new Map<number, SlotRangeInput[]>();
  const seenKeys = new Set<string>();

  for (const slot of slots) {
    const startMin = parseTimeMinutes(slot.startTime);
    const endMin = parseTimeMinutes(slot.endTime);

    if (endMin <= startMin) {
      throw new AppError(
        400,
        `Invalid time range on ${getDayName(slot.dayOfWeek)}: start time (${slot.startTime}) must be earlier than end time (${slot.endTime}).`,
        'INVALID_AVAILABILITY_RANGE'
      );
    }

    const dedupeKey = `${slot.dayOfWeek}:${slot.startTime}:${slot.endTime}`;
    if (seenKeys.has(dedupeKey)) {
      throw new AppError(
        400,
        `Duplicate availability entry on ${getDayName(slot.dayOfWeek)} (${slot.startTime} - ${slot.endTime}).`,
        'DUPLICATE_AVAILABILITY_SLOT'
      );
    }
    seenKeys.add(dedupeKey);

    const daySlots = byDay.get(slot.dayOfWeek) ?? [];
    daySlots.push(slot);
    byDay.set(slot.dayOfWeek, daySlots);
  }

  for (const [day, daySlots] of byDay.entries()) {
    const active = daySlots
      .filter((s) => s.isActive)
      .sort((a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime));
    for (let i = 1; i < active.length; i++) {
      const prev = active[i - 1];
      const curr = active[i];
      if (parseTimeMinutes(curr.startTime) < parseTimeMinutes(prev.endTime)) {
        throw new AppError(
          400,
          `Overlapping availability slots on ${getDayName(day)}: ${prev.startTime}-${prev.endTime} overlaps with ${curr.startTime}-${curr.endTime}.`,
          'OVERLAPPING_AVAILABILITY_SLOT'
        );
      }
    }
  }
}

export function resolveAppointmentWindow(apt: {
  appointmentDate: Date;
  startAt: Date | null;
  endAt: Date | null;
  durationMinutes: number;
}): { startAt: Date; endAt: Date } {
  const startAt = apt.startAt ?? apt.appointmentDate;
  const endAt =
    apt.endAt ?? new Date(startAt.getTime() + (apt.durationMinutes || 30) * 60_000);
  return { startAt, endAt };
}

function getRequestAuditCtx(userId: string, req?: Request) {
  return {
    userId,
    targetUserId: userId,
    eventType: 'ACCOUNT' as const,
    ipAddress: req?.ip ?? null,
    userAgent: req?.get('user-agent') ?? null,
  };
}

async function ensureActiveBookingsRemainCovered(params: {
  doctorUserId: string;
  doctorProfileId: string;
  timezone: string;
  candidateWeeklySlots: SlotRangeInput[];
  overrides: Array<{
    date: string;
    isUnavailable: boolean;
    startTime: string | null;
    endTime: string | null;
    consultationMode: string | null;
  }>;
}) {
  const now = new Date();
  const activeAppointments = await prisma.appointment.findMany({
    where: {
      doctorId: params.doctorUserId,
      status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
      OR: [
        { startAt: { gte: now } },
        { startAt: null, appointmentDate: { gte: now } },
      ],
    },
    select: {
      id: true,
      appointmentDate: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
      timeLabel: true,
      consultationType: true,
      mode: true,
    },
  });

  for (const apt of activeAppointments) {
    const { startAt, endAt } = resolveAppointmentWindow(apt);
    const localStart = getZonedDateParts(startAt, params.timezone);
    const localEnd = getZonedDateParts(endAt, params.timezone);
    const dateStr = localStart.dateStr;
    const startMin = localStart.minutesFromMidnight;
    const endMin =
      localEnd.dateStr === dateStr
        ? localEnd.minutesFromMidnight
        : Math.round((endAt.getTime() - startAt.getTime()) / 60_000) + startMin;

    const dateOverrides = params.overrides.filter((o) => o.date === dateStr);
    if (dateOverrides.some((o) => o.isUnavailable)) {
      throw new AppError(
        409,
        `Cannot mark ${dateStr} unavailable because an active appointment (${apt.timeLabel}) is scheduled on that date. Please cancel or reschedule it first.`,
        'AVAILABILITY_CONFLICT_WITH_BOOKINGS'
      );
    }

    const customOverrides = dateOverrides.filter(
      (o) => !o.isUnavailable && o.startTime && o.endTime
    );

    const windows =
      customOverrides.length > 0
        ? customOverrides.map((o) => ({
            startMin: parseTimeMinutes(o.startTime!),
            endMin: parseTimeMinutes(o.endTime!),
            consultationMode: o.consultationMode ?? 'Video & In-Person',
          }))
        : params.candidateWeeklySlots
            .filter(
              (s) => s.isActive && s.dayOfWeek === getDayOfWeekFromDateStr(dateStr)
            )
            .map((s) => ({
              startMin: parseTimeMinutes(s.startTime),
              endMin: parseTimeMinutes(s.endTime),
              consultationMode: s.consultationMode,
            }));

    const requestedType = normalizeConsultationType(apt.consultationType || apt.mode);
    const covered = windows.some(
      (w) =>
        w.startMin <= startMin &&
        w.endMin >= endMin &&
        isModeCompatible(w.consultationMode, requestedType)
    );

    if (!covered) {
      throw new AppError(
        409,
        `Schedule update conflicts with an active patient appointment on ${dateStr} (${apt.timeLabel}). Keep that window available or manage the appointment first.`,
        'AVAILABILITY_CONFLICT_WITH_BOOKINGS'
      );
    }
  }
}

function serializeDoctorAvailabilityResponse(profile: {
  id: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  timezone: string;
  requiresApproval: boolean;
  availability: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    consultationMode: string;
    isActive: boolean;
  }>;
  availabilityOverrides: Array<{
    id: string;
    date: string;
    isUnavailable: boolean;
    startTime: string | null;
    endTime: string | null;
    consultationMode: string | null;
    reason: string | null;
  }>;
}) {
  return {
    settings: {
      slotDurationMinutes: profile.slotDurationMinutes,
      bufferMinutes: profile.bufferMinutes,
      timezone: profile.timezone,
      requiresApproval: profile.requiresApproval,
    },
    weeklySlots: [...profile.availability]
      .sort(
        (a, b) =>
          a.dayOfWeek - b.dayOfWeek ||
          parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime)
      )
      .map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        dayName: getDayName(s.dayOfWeek),
        startTime: s.startTime,
        endTime: s.endTime,
        consultationMode: s.consultationMode,
        isActive: s.isActive,
      })),
    overrides: [...profile.availabilityOverrides]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((o) => ({
        id: o.id,
        date: o.date,
        isUnavailable: o.isUnavailable,
        startTime: o.startTime,
        endTime: o.endTime,
        consultationMode: o.consultationMode,
        reason: o.reason,
      })),
  };
}

export async function getDoctorAvailabilityConfig(doctorUserId: string) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: {
      availability: true,
      availabilityOverrides: true,
    },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  return serializeDoctorAvailabilityResponse(profile);
}

export async function replaceDoctorAvailability(
  doctorUserId: string,
  input: z.infer<typeof replaceDoctorAvailabilitySchema>,
  req?: Request
) {
  validateWeeklySlots(input.slots);

  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: { availabilityOverrides: true },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const nextTimezone = input.timezone ?? profile.timezone;

  await ensureActiveBookingsRemainCovered({
    doctorUserId,
    doctorProfileId: profile.id,
    timezone: nextTimezone,
    candidateWeeklySlots: input.slots,
    overrides: profile.availabilityOverrides,
  });

  await prisma.$transaction(async (tx) => {
    await tx.doctorProfile.update({
      where: { id: profile.id },
      data: {
        ...(input.slotDurationMinutes !== undefined
          ? { slotDurationMinutes: input.slotDurationMinutes }
          : {}),
        ...(input.bufferMinutes !== undefined ? { bufferMinutes: input.bufferMinutes } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.requiresApproval !== undefined
          ? { requiresApproval: input.requiresApproval }
          : {}),
      },
    });

    await tx.doctorAvailability.deleteMany({
      where: { doctorProfileId: profile.id },
    });

    if (input.slots.length > 0) {
      await tx.doctorAvailability.createMany({
        data: input.slots.map((slot) => ({
          doctorProfileId: profile.id,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          consultationMode: slot.consultationMode,
          isActive: slot.isActive,
        })),
      });
    }
  });

  await recordAuditLog('DOCTOR_AVAILABILITY_UPDATED', getRequestAuditCtx(doctorUserId, req), {
    slotsCount: input.slots.length,
    slotDurationMinutes: input.slotDurationMinutes ?? profile.slotDurationMinutes,
    bufferMinutes: input.bufferMinutes ?? profile.bufferMinutes,
    timezone: nextTimezone,
  });

  return getDoctorAvailabilityConfig(doctorUserId);
}

export async function addDoctorAvailabilitySlot(
  doctorUserId: string,
  input: z.infer<typeof createAvailabilitySlotSchema>,
  req?: Request
) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: { availability: true },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const combined: SlotRangeInput[] = [
    ...profile.availability.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      consultationMode: (AVAILABILITY_MODES.includes(s.consultationMode as AvailabilityMode)
        ? s.consultationMode
        : 'Video & In-Person') as AvailabilityMode,
      isActive: s.isActive,
    })),
    input,
  ];

  validateWeeklySlots(combined);

  await prisma.doctorAvailability.create({
    data: {
      doctorProfileId: profile.id,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      consultationMode: input.consultationMode,
      isActive: input.isActive,
    },
  });

  await recordAuditLog('DOCTOR_AVAILABILITY_SLOT_ADDED', getRequestAuditCtx(doctorUserId, req), {
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  return getDoctorAvailabilityConfig(doctorUserId);
}

export async function deleteDoctorAvailabilitySlot(
  doctorUserId: string,
  slotId: string,
  req?: Request
) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: { availability: true, availabilityOverrides: true },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const target = profile.availability.find((s) => s.id === slotId);
  if (!target) {
    throw new AppError(404, 'Availability slot not found.', 'AVAILABILITY_SLOT_NOT_FOUND');
  }

  const remaining: SlotRangeInput[] = profile.availability
    .filter((s) => s.id !== slotId)
    .map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      consultationMode: (AVAILABILITY_MODES.includes(s.consultationMode as AvailabilityMode)
        ? s.consultationMode
        : 'Video & In-Person') as AvailabilityMode,
      isActive: s.isActive,
    }));

  await ensureActiveBookingsRemainCovered({
    doctorUserId,
    doctorProfileId: profile.id,
    timezone: profile.timezone,
    candidateWeeklySlots: remaining,
    overrides: profile.availabilityOverrides,
  });

  await prisma.doctorAvailability.delete({ where: { id: slotId } });

  await recordAuditLog(
    'DOCTOR_AVAILABILITY_SLOT_DELETED',
    getRequestAuditCtx(doctorUserId, req),
    { slotId }
  );

  return getDoctorAvailabilityConfig(doctorUserId);
}

export async function upsertDoctorAvailabilityOverride(
  doctorUserId: string,
  input: z.infer<typeof createAvailabilityOverrideSchema>,
  req?: Request
) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: { availability: true, availabilityOverrides: true },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const todayStr = getTodayDateStrInTimeZone(profile.timezone);
  if (input.date < todayStr) {
    throw new AppError(
      400,
      'Date-specific availability overrides cannot be created for past dates.',
      'PAST_OVERRIDE_DATE'
    );
  }

  if (!input.isUnavailable) {
    if (!input.startTime || !input.endTime) {
      throw new AppError(
        400,
        'Custom availability overrides require both startTime and endTime.',
        'MISSING_OVERRIDE_TIMES'
      );
    }
    if (parseTimeMinutes(input.endTime) <= parseTimeMinutes(input.startTime)) {
      throw new AppError(
        400,
        'Override start time must be earlier than end time.',
        'INVALID_AVAILABILITY_RANGE'
      );
    }
  }

  const existingWithoutSameDate = profile.availabilityOverrides.filter(
    (o) => o.date !== input.date
  );
  const candidateOverride = {
    date: input.date,
    isUnavailable: input.isUnavailable,
    startTime: input.isUnavailable ? null : input.startTime ?? null,
    endTime: input.isUnavailable ? null : input.endTime ?? null,
    consultationMode: input.isUnavailable
      ? null
      : input.consultationMode ?? 'Video & In-Person',
  };

  await ensureActiveBookingsRemainCovered({
    doctorUserId,
    doctorProfileId: profile.id,
    timezone: profile.timezone,
    candidateWeeklySlots: profile.availability.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      consultationMode: (AVAILABILITY_MODES.includes(s.consultationMode as AvailabilityMode)
        ? s.consultationMode
        : 'Video & In-Person') as AvailabilityMode,
      isActive: s.isActive,
    })),
    overrides: [...existingWithoutSameDate, candidateOverride],
  });

  await prisma.$transaction(async (tx) => {
    await tx.doctorAvailabilityOverride.deleteMany({
      where: { doctorProfileId: profile.id, date: input.date },
    });

    await tx.doctorAvailabilityOverride.create({
      data: {
        doctorProfileId: profile.id,
        date: input.date,
        isUnavailable: input.isUnavailable,
        startTime: input.isUnavailable ? null : input.startTime ?? null,
        endTime: input.isUnavailable ? null : input.endTime ?? null,
        consultationMode: input.isUnavailable
          ? null
          : input.consultationMode ?? 'Video & In-Person',
        reason: input.reason ?? null,
      },
    });
  });

  await recordAuditLog(
    'DOCTOR_AVAILABILITY_OVERRIDE_SAVED',
    getRequestAuditCtx(doctorUserId, req),
    { date: input.date, isUnavailable: input.isUnavailable }
  );

  return getDoctorAvailabilityConfig(doctorUserId);
}

export async function deleteDoctorAvailabilityOverride(
  doctorUserId: string,
  overrideId: string,
  req?: Request
) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: { availability: true, availabilityOverrides: true },
  });

  if (!profile) {
    throw new AppError(404, 'Doctor profile not found.', 'DOCTOR_PROFILE_NOT_FOUND');
  }

  const target = profile.availabilityOverrides.find((o) => o.id === overrideId);
  if (!target) {
    throw new AppError(404, 'Availability override not found.', 'OVERRIDE_NOT_FOUND');
  }

  await ensureActiveBookingsRemainCovered({
    doctorUserId,
    doctorProfileId: profile.id,
    timezone: profile.timezone,
    candidateWeeklySlots: profile.availability.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      consultationMode: (AVAILABILITY_MODES.includes(s.consultationMode as AvailabilityMode)
        ? s.consultationMode
        : 'Video & In-Person') as AvailabilityMode,
      isActive: s.isActive,
    })),
    overrides: profile.availabilityOverrides.filter((o) => o.id !== overrideId),
  });

  await prisma.doctorAvailabilityOverride.delete({ where: { id: overrideId } });

  await recordAuditLog(
    'DOCTOR_AVAILABILITY_OVERRIDE_DELETED',
    getRequestAuditCtx(doctorUserId, req),
    { overrideId, date: target.date }
  );

  return getDoctorAvailabilityConfig(doctorUserId);
}

export interface GeneratedTimeSlot {
  startTime: string;
  endTime: string;
  startAt: string;
  endAt: string;
  timeLabel: string;
  durationMinutes: number;
  consultationMode: string;
  allowedModes: CanonicalConsultationType[];
}

export interface DoctorSlotsResult {
  doctorId: string;
  date: string;
  timezone: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  isUnavailable: boolean;
  unavailableReason: string | null;
  slots: GeneratedTimeSlot[];
}

export async function computeDoctorSlotsForDate(
  doctorUserId: string,
  dateStr: string,
  requestedConsultationType?: string,
  dbClient: Prisma.TransactionClient | typeof prisma = prisma,
  excludeAppointmentId?: string
): Promise<DoctorSlotsResult> {
  const profile = await dbClient.doctorProfile.findUnique({
    where: { userId: doctorUserId },
    include: {
      user: {
        select: {
          id: true,
          accountStatus: true,
          emailVerified: true,
          phoneVerified: true,
        },
      },
      availability: { where: { isActive: true } },
      availabilityOverrides: { where: { date: dateStr } },
    },
  });

  if (
    !profile ||
    profile.verificationStatus !== DoctorVerificationStatus.VERIFIED ||
    profile.user.accountStatus !== AccountStatus.ACTIVE ||
    !profile.user.emailVerified ||
    !profile.user.phoneVerified ||
    profile.deletionRequestedAt !== null
  ) {
    throw new AppError(
      404,
      'Verified and active doctor not found.',
      'DOCTOR_NOT_AVAILABLE'
    );
  }

  const timezone = profile.timezone || 'UTC';
  const now = new Date();
  const todayInTz = getTodayDateStrInTimeZone(timezone, now);
  const maxAllowedDate = addDaysYyyyMmDd(todayInTz, 90);

  if (dateStr < todayInTz) {
    return {
      doctorId: doctorUserId,
      date: dateStr,
      timezone,
      slotDurationMinutes: profile.slotDurationMinutes,
      bufferMinutes: profile.bufferMinutes,
      isUnavailable: true,
      unavailableReason: 'Cannot book appointments in the past.',
      slots: [],
    };
  }

  if (dateStr > maxAllowedDate) {
    return {
      doctorId: doctorUserId,
      date: dateStr,
      timezone,
      slotDurationMinutes: profile.slotDurationMinutes,
      bufferMinutes: profile.bufferMinutes,
      isUnavailable: true,
      unavailableReason: 'Bookings are only open up to 90 days in advance.',
      slots: [],
    };
  }

  const unavailableOverride = profile.availabilityOverrides.find((o) => o.isUnavailable);
  if (unavailableOverride) {
    return {
      doctorId: doctorUserId,
      date: dateStr,
      timezone,
      slotDurationMinutes: profile.slotDurationMinutes,
      bufferMinutes: profile.bufferMinutes,
      isUnavailable: true,
      unavailableReason: unavailableOverride.reason || 'Doctor is unavailable on this date.',
      slots: [],
    };
  }

  const customOverrides = profile.availabilityOverrides.filter(
    (o) => !o.isUnavailable && o.startTime && o.endTime
  );

  const dayOfWeek = getDayOfWeekFromDateStr(dateStr);
  const windows =
    customOverrides.length > 0
      ? customOverrides.map((o) => ({
          startMin: parseTimeMinutes(o.startTime!),
          endMin: parseTimeMinutes(o.endTime!),
          consultationMode: o.consultationMode || 'Video & In-Person',
        }))
      : profile.availability
          .filter((a) => a.dayOfWeek === dayOfWeek)
          .sort((a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime))
          .map((a) => ({
            startMin: parseTimeMinutes(a.startTime),
            endMin: parseTimeMinutes(a.endTime),
            consultationMode: a.consultationMode,
          }));

  if (windows.length === 0) {
    return {
      doctorId: doctorUserId,
      date: dateStr,
      timezone,
      slotDurationMinutes: profile.slotDurationMinutes,
      bufferMinutes: profile.bufferMinutes,
      isUnavailable: false,
      unavailableReason: null,
      slots: [],
    };
  }

  const dayStartUtc = new Date(
    zonedDateTimeToUtc(dateStr, '00:00', timezone).getTime() - 12 * 3600_000
  );
  const dayEndUtc = new Date(
    zonedDateTimeToUtc(dateStr, '23:59', timezone).getTime() + 12 * 3600_000
  );

  const existingBookings = await dbClient.appointment.findMany({
    where: {
      doctorId: doctorUserId,
      status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      OR: [
        { startAt: { gte: dayStartUtc, lte: dayEndUtc } },
        { appointmentDate: { gte: dayStartUtc, lte: dayEndUtc } },
      ],
    },
    select: {
      id: true,
      appointmentDate: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
    },
  });

  const bookedRanges = existingBookings.map((b) => resolveAppointmentWindow(b));
  const duration = profile.slotDurationMinutes || 30;
  const buffer = profile.bufferMinutes || 0;
  const step = duration + buffer;
  const canonicalFilter = requestedConsultationType
    ? normalizeConsultationType(requestedConsultationType)
    : null;

  const slots: GeneratedTimeSlot[] = [];

  for (const win of windows) {
    if (canonicalFilter && !isModeCompatible(win.consultationMode, canonicalFilter)) {
      continue;
    }

    for (let cursor = win.startMin; cursor + duration <= win.endMin; cursor += step) {
      const startTime = formatMinutesHhMm(cursor);
      const endTime = formatMinutesHhMm(cursor + duration);
      const startAt = zonedDateTimeToUtc(dateStr, startTime, timezone);
      const endAt = new Date(startAt.getTime() + duration * 60_000);

      if (startAt.getTime() <= now.getTime()) {
        continue;
      }

      const overlaps = bookedRanges.some(
        (br) => br.startAt.getTime() < endAt.getTime() && br.endAt.getTime() > startAt.getTime()
      );
      if (overlaps) {
        continue;
      }

      slots.push({
        startTime,
        endTime,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        timeLabel: formatMinutesRangeLabel(cursor, duration),
        durationMinutes: duration,
        consultationMode: win.consultationMode,
        allowedModes: getAllowedConsultationTypes(win.consultationMode),
      });
    }
  }

  return {
    doctorId: doctorUserId,
    date: dateStr,
    timezone,
    slotDurationMinutes: duration,
    bufferMinutes: buffer,
    isUnavailable: false,
    unavailableReason: null,
    slots,
  };
}
