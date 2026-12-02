import { MedicalRecordCategory } from '@prisma/client';
import { z } from 'zod';

const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const MEDICAL_RECORD_CATEGORIES = [
  MedicalRecordCategory.LABORATORY,
  MedicalRecordCategory.PRESCRIPTION,
  MedicalRecordCategory.IMAGING,
  MedicalRecordCategory.CONSULTATION,
  MedicalRecordCategory.VACCINATION,
  MedicalRecordCategory.DISCHARGE_SUMMARY,
  MedicalRecordCategory.GENERAL,
] as const;

export const uploadRecordMetadataSchema = z
  .object({
    category: z.nativeEnum(MedicalRecordCategory),
    title: z.string().trim().max(160).optional().default(''),
    description: z.string().trim().max(1000).optional().default(''),
    doctorId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
    appointmentId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
  })
  .strict();

export const updateRecordMetadataSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Document title must be at least 2 characters.')
      .max(160)
      .optional(),
    category: z.nativeEnum(MedicalRecordCategory).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    doctorId: z
      .string()
      .trim()
      .max(64)
      .nullable()
      .optional()
      .transform((v) => (v === '' ? null : v)),
    appointmentId: z
      .string()
      .trim()
      .max(64)
      .nullable()
      .optional()
      .transform((v) => (v === '' ? null : v)),
  })
  .strict();

export const listPatientRecordsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  category: z.enum(['ALL', ...MEDICAL_RECORD_CATEGORIES]).optional().default('ALL'),
  doctorId: z.string().trim().max(64).optional().default(''),
  appointmentId: z.string().trim().max(64).optional().default(''),
  fromDate: z
    .string()
    .trim()
    .refine((v) => v === '' || DATE_YYYY_MM_DD_REGEX.test(v), 'Invalid fromDate format.')
    .optional()
    .default(''),
  toDate: z
    .string()
    .trim()
    .refine((v) => v === '' || DATE_YYYY_MM_DD_REGEX.test(v), 'Invalid toDate format.')
    .optional()
    .default(''),
  sortBy: z.enum(['newest', 'oldest', 'name']).optional().default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createRecordPermissionSchema = z
  .object({
    doctorId: z.string().trim().min(5, 'Doctor selection is required.').max(64),
    recordId: z
      .string()
      .trim()
      .max(64)
      .nullable()
      .optional()
      .transform((v) => (v === '' ? null : v)),
    appointmentId: z
      .string()
      .trim()
      .max(64)
      .nullable()
      .optional()
      .transform((v) => (v === '' ? null : v)),
    scope: z.enum(['READ', 'READ_AND_UPLOAD']).default('READ'),
    expiresAt: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid expiration date.'),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .strict();

export const updateRecordPermissionSchema = z
  .object({
    scope: z.enum(['READ', 'READ_AND_UPLOAD']).optional(),
    isActive: z.boolean().optional(),
    expiresAt: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => v === undefined || v === null || v === '' || !Number.isNaN(Date.parse(v)), 'Invalid expiration date.'),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .strict();
