import { z } from 'zod';
import { passwordSchema } from './authSchemas.js';

const NAME_REGEX = /^[a-zA-Z\s.'-]+$/;
const MED_REG_REGEX = /^[a-zA-Z0-9/_-]+$/;

const safePhotoUrlSchema = z
  .string()
  .trim()
  .max(500, 'Profile photo URL is too long.')
  .refine(
    (val) => {
      if (val === '') return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Profile photo URL must be a valid http(s) URL.' }
  );

export const updateDoctorProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name cannot exceed 100 characters.')
      .regex(NAME_REGEX, 'Full name contains invalid characters.')
      .optional(),
    profilePhotoUrl: safePhotoUrlSchema.optional().nullable(),
    specialization: z
      .string()
      .trim()
      .min(2, 'Specialization must be at least 2 characters.')
      .max(100, 'Specialization cannot exceed 100 characters.')
      .optional(),
    qualification: z
      .string()
      .trim()
      .min(2, 'Qualification must be at least 2 characters.')
      .max(120, 'Qualification cannot exceed 120 characters.')
      .optional(),
    medicalRegistrationNumber: z
      .string()
      .trim()
      .min(4, 'Medical registration number must be at least 4 characters.')
      .max(60, 'Medical registration number is too long.')
      .regex(MED_REG_REGEX, 'Medical registration number contains invalid characters.')
      .optional(),
    experience: z.coerce
      .number()
      .int('Experience must be a whole number of years.')
      .min(0, 'Experience cannot be negative.')
      .max(70, 'Experience cannot exceed 70 years.')
      .optional(),
    clinicName: z.string().trim().max(150).optional().nullable(),
    clinicAddress: z.string().trim().max(250).optional().nullable(),
    biography: z.string().trim().max(1500).optional().nullable(),
    consultationInfo: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const resubmitDoctorVerificationSchema = z
  .object({
    specialization: z
      .string()
      .trim()
      .min(2, 'Specialization is required.')
      .max(100),
    qualification: z
      .string()
      .trim()
      .min(2, 'Qualification is required.')
      .max(120),
    medicalRegistrationNumber: z
      .string()
      .trim()
      .min(4, 'Medical registration number is required.')
      .max(60)
      .regex(MED_REG_REGEX, 'Medical registration number contains invalid characters.'),
    experience: z.coerce.number().int().min(0).max(70),
    clinicName: z.string().trim().max(150).optional().nullable(),
    additionalDetails: z
      .string()
      .trim()
      .min(10, 'Please provide details explaining your updated submission (at least 10 characters).')
      .max(1000),
  })
  .strict();

export const updateDoctorNotificationsSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    markAll: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Boolean(data.id) || data.markAll === true, {
    message: 'Specify a notification id or markAll: true.',
  });

export const updateDoctorSettingsSchema = z
  .object({
    emailNotificationsEnabled: z.boolean().optional(),
    appointmentNotificationsEnabled: z.boolean().optional(),
  })
  .strict();

export const updateDoctorNotificationPreferencesSchema = z
  .object({
    appointmentNotifications: z.boolean().optional(),
    medicationReminders: z.boolean().optional(),
    reportNotifications: z.boolean().optional(),
    accountNotifications: z.boolean().optional(),
    inAppNotifications: z.boolean().optional(),
    emailNotifications: z.boolean().optional(),
    reminderLeadMinutes: z.coerce.number().int().min(5).max(1440).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const doctorChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const doctorDeletionRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Please confirm your password.').max(128),
  reason: z.string().trim().max(300).optional(),
});
