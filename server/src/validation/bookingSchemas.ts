import { z } from 'zod';

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const AVAILABILITY_MODES = ['Video & In-Person', 'Video Only', 'In-Person'] as const;
export const CONSULTATION_TYPES = [
  'Video Consultation',
  'In-Person',
  'Video',
  'Clinic Visit',
] as const;
export const SLOT_DURATIONS = [15, 30, 45, 60] as const;

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidDateYyyyMmDd(value: string): boolean {
  if (!DATE_YYYY_MM_DD_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const weeklyAvailabilitySlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(TIME_24H_REGEX, 'Start time must be in HH:MM (24h) format.'),
    endTime: z.string().regex(TIME_24H_REGEX, 'End time must be in HH:MM (24h) format.'),
    consultationMode: z.enum(AVAILABILITY_MODES).default('Video & In-Person'),
    isActive: z.boolean().default(true),
  })
  .strict();

export const replaceDoctorAvailabilitySchema = z
  .object({
    slotDurationMinutes: z
      .number()
      .int()
      .refine((v) => (SLOT_DURATIONS as readonly number[]).includes(v), {
        message: 'Appointment duration must be 15, 30, 45, or 60 minutes.',
      })
      .optional(),
    bufferMinutes: z.number().int().min(0).max(60).optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, 'Invalid IANA timezone identifier.')
      .optional(),
    requiresApproval: z.boolean().optional(),
    slots: z.array(weeklyAvailabilitySlotSchema).max(70),
  })
  .strict();

export const createAvailabilitySlotSchema = weeklyAvailabilitySlotSchema;

export const createAvailabilityOverrideSchema = z
  .object({
    date: z
      .string()
      .trim()
      .refine(isValidDateYyyyMmDd, 'Override date must be a valid YYYY-MM-DD date.'),
    isUnavailable: z.boolean().default(true),
    startTime: z
      .string()
      .regex(TIME_24H_REGEX, 'Start time must be in HH:MM format.')
      .nullable()
      .optional(),
    endTime: z
      .string()
      .regex(TIME_24H_REGEX, 'End time must be in HH:MM format.')
      .nullable()
      .optional(),
    consultationMode: z.enum(AVAILABILITY_MODES).nullable().optional(),
    reason: z.string().trim().max(240).nullable().optional(),
  })
  .strict();

export const doctorDiscoveryQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  specialization: z.string().trim().max(100).optional().default('ALL'),
  minExperience: z.coerce.number().int().min(0).max(80).optional().default(0),
  mode: z.enum(['ALL', ...AVAILABILITY_MODES]).optional().default('ALL'),
  availability: z.enum(['ALL', 'TODAY', 'THIS_WEEK', 'CONFIGURED']).optional().default('ALL'),
  sortBy: z
    .enum(['NAME_ASC', 'EXPERIENCE_DESC', 'AVAILABILITY_SOONEST'])
    .optional()
    .default('NAME_ASC'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const doctorSlotsQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .refine(isValidDateYyyyMmDd, 'Date must be a valid YYYY-MM-DD string.'),
  consultationType: z.enum(CONSULTATION_TYPES).optional(),
});

export const createAppointmentSchema = z
  .object({
    doctorId: z.string().trim().min(5, 'Doctor ID is required.').max(64),
    date: z
      .string()
      .trim()
      .refine(isValidDateYyyyMmDd, 'Appointment date must be a valid YYYY-MM-DD string.'),
    startTime: z.string().regex(TIME_24H_REGEX, 'Start time must be in HH:MM (24h) format.'),
    consultationType: z.enum(CONSULTATION_TYPES).default('Video Consultation'),
    notes: z.string().trim().max(1000).optional().default(''),
  })
  .strict();

export const cancelAppointmentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, 'Please provide a brief reason (at least 3 characters) for cancellation.')
      .max(500),
    confirmed: z.literal(true, {
      message: 'Explicit cancellation confirmation is required.',
    }),
  })
  .strict();

export const doctorRejectOrCancelSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, 'Please provide a reason (at least 3 characters).')
      .max(500),
  })
  .strict();

export const rescheduleAppointmentSchema = z
  .object({
    date: z
      .string()
      .trim()
      .refine(isValidDateYyyyMmDd, 'New date must be a valid YYYY-MM-DD string.'),
    startTime: z.string().regex(TIME_24H_REGEX, 'Start time must be in HH:MM (24h) format.'),
    consultationType: z.enum(CONSULTATION_TYPES).optional(),
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();
