import { z } from 'zod';
import { passwordSchema } from './authSchemas.js';

const NAME_REGEX = /^[a-zA-Z\s.'-]+$/;
const PHONE_REGEX = /^[+]?[0-9\s().-]{7,20}$/;

export const updatePatientProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name cannot exceed 100 characters.')
      .regex(NAME_REGEX, 'Full name contains invalid characters.')
      .optional(),
    dateOfBirth: z
      .string()
      .trim()
      .refine((val) => val === '' || /^\d{4}-\d{2}-\d{2}$/.test(val), {
        message: 'Date of birth must be in YYYY-MM-DD format.',
      })
      .refine((val) => {
        if (!val) return true;
        const parsed = new Date(val);
        return !Number.isNaN(parsed.getTime()) && parsed <= new Date();
      }, 'Date of birth cannot be in the future.')
      .optional()
      .nullable(),
    gender: z
      .enum(['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'])
      .optional()
      .nullable(),
    address: z.string().trim().max(250, 'Address cannot exceed 250 characters.').optional().nullable(),
    emergencyContactName: z
      .string()
      .trim()
      .max(100, 'Emergency contact name cannot exceed 100 characters.')
      .refine((val) => val === '' || NAME_REGEX.test(val), {
        message: 'Emergency contact name contains invalid characters.',
      })
      .optional()
      .nullable(),
    emergencyContactPhone: z
      .string()
      .trim()
      .refine((val) => val === '' || PHONE_REGEX.test(val), {
        message: 'Please provide a valid emergency contact phone number.',
      })
      .optional()
      .nullable(),
    emailNotificationsEnabled: z.boolean().optional(),
    appointmentNotificationsEnabled: z.boolean().optional(),
  })
  .strict();

export const createReminderSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Reminder title must be at least 2 characters.')
    .max(120, 'Reminder title cannot exceed 120 characters.'),
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters.').optional().or(z.literal('')),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please provide a valid date (YYYY-MM-DD).'),
  scheduledTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Please provide a valid time (HH:MM).'),
});

export const updateReminderSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Reminder title must be at least 2 characters.')
      .max(120, 'Reminder title cannot exceed 120 characters.')
      .optional(),
    notes: z.string().trim().max(300).optional().nullable(),
    scheduledDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please provide a valid date (YYYY-MM-DD).')
      .optional(),
    scheduledTime: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}$/, 'Please provide a valid time (HH:MM).')
      .optional(),
    status: z.enum(['ACTIVE', 'COMPLETED', 'PAUSED']).optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const deletionRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Please confirm your password to submit a deletion request.').max(128),
  reason: z.string().trim().max(300).optional(),
});
