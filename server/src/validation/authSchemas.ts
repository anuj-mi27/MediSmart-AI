import { z } from 'zod';

const NAME_REGEX = /^[a-zA-Z\s.'-]+$/;
const PHONE_REGEX = /^[+]?[0-9\s().-]{7,20}$/;
const MED_REG_REGEX = /^[a-zA-Z0-9/_-]+$/;

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character.');

export const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_REGEX, 'Please provide a valid phone number.')
  .refine((val) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
  }, 'Phone number must contain between 7 and 15 digits.');

const baseRegistrationFields = {
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name cannot exceed 100 characters.')
    .regex(NAME_REGEX, 'Full name contains invalid characters.'),
  email: z
    .string()
    .trim()
    .email('Please provide a valid email address.')
    .max(254, 'Email address is too long.'),
  phone: phoneSchema,
  supabaseUserId: z.string().uuid('Invalid Supabase user identifier.').optional(),
  password: passwordSchema.optional(),
  confirmPassword: z.string().optional(),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the Terms of Service and Privacy Policy.' }),
  }),
};

function validateAuthCredentials(
  data: { supabaseUserId?: string; password?: string; confirmPassword?: string },
  ctx: z.RefinementCtx
) {
  if (!data.supabaseUserId) {
    if (!data.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password is required.',
      });
    }
    if (!data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Please confirm your password.',
      });
    } else if (data.password && data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  }
}

export const registerCheckSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please provide a valid email address.')
    .max(254, 'Email address is too long.'),
  phone: phoneSchema,
  medicalRegistrationNumber: z
    .string()
    .trim()
    .min(4, 'Medical registration number must be at least 4 characters.')
    .max(60, 'Medical registration number is too long.')
    .regex(MED_REG_REGEX, 'Medical registration number contains invalid characters.')
    .optional(),
});

export const patientRegisterSchema = z
  .object(baseRegistrationFields)
  .superRefine(validateAuthCredentials);

export const doctorRegisterSchema = z
  .object({
    ...baseRegistrationFields,
    specialization: z
      .string()
      .trim()
      .min(2, 'Specialization is required.')
      .max(100, 'Specialization is too long.'),
    qualification: z
      .string()
      .trim()
      .min(2, 'Qualification is required.')
      .max(120, 'Qualification is too long.'),
    medicalRegistrationNumber: z
      .string()
      .trim()
      .min(4, 'Medical registration number must be at least 4 characters.')
      .max(60, 'Medical registration number is too long.')
      .regex(MED_REG_REGEX, 'Medical registration number contains invalid characters.'),
    experience: z.coerce
      .number()
      .int('Experience must be a whole number of years.')
      .min(0, 'Experience cannot be negative.')
      .max(70, 'Experience cannot exceed 70 years.'),
    clinicName: z
      .string()
      .trim()
      .max(150, 'Clinic or hospital name cannot exceed 150 characters.')
      .optional()
      .or(z.literal('')),
  })
  .superRefine(validateAuthCredentials);

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(254),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid.').max(256),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(254),
});

export const sendPhoneOtpSchema = z.object({
  phone: phoneSchema.optional(),
});

export const verifyPhoneOtpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(254),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Reset token is invalid.').max(256),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });
