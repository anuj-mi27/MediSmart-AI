import { z } from 'zod';
import { passwordSchema } from './authSchemas.js';

const NAME_REGEX = /^[a-zA-Z\s.'-]+$/;

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  filter: z.enum(['ALL', 'PATIENT', 'DOCTOR', 'ACTIVE', 'SUSPENDED']).optional().default('ALL'),
  sort: z.enum(['newest', 'oldest', 'name', 'role']).optional().default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const adminUserStatusUpdateSchema = z
  .object({
    accountStatus: z.enum(['ACTIVE', 'SUSPENDED']),
    reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.accountStatus !== 'SUSPENDED' || (data.reason !== undefined && data.reason.trim().length >= 5),
    {
      path: ['reason'],
      message: 'A suspension reason of at least 5 characters is required.',
    }
  );

export const adminDoctorsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  verificationStatus: z
    .enum(['ALL', 'PENDING', 'VERIFIED', 'REJECTED', 'NEEDS_ADDITIONAL_INFO'])
    .optional()
    .default('ALL'),
  accountStatus: z
    .enum(['ALL', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED'])
    .optional()
    .default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const adminDoctorVerifySchema = z
  .object({
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminDoctorReasonSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'Please provide a clear reason (at least 5 characters).')
      .max(1000, 'Reason cannot exceed 1000 characters.'),
  })
  .strict();

export const adminAppointmentsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  status: z
    .enum(['ALL', 'UPCOMING', 'PENDING', 'COMPLETED', 'CANCELLED', 'REJECTED'])
    .optional()
    .default('ALL'),
  fromDate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid fromDate format.')
    .optional()
    .default(''),
  toDate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid toDate format.')
    .optional()
    .default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const adminAuditLogsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  eventType: z
    .enum(['ALL', 'ADMIN', 'VERIFICATION', 'ACCOUNT', 'SECURITY', 'AUTH'])
    .optional()
    .default('ALL'),
  fromDate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid fromDate format.')
    .optional()
    .default(''),
  toDate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid toDate format.')
    .optional()
    .default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const adminUpdateSettingsSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100)
      .regex(NAME_REGEX, 'Full name contains invalid characters.')
      .optional(),
    department: z.string().trim().min(2).max(100).optional(),
    emailNotificationsEnabled: z.boolean().optional(),
    securityAlertsEnabled: z.boolean().optional(),
    compactTables: z.boolean().optional(),
  })
  .strict();

export const adminChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });
