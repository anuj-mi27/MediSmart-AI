import { Router } from 'express';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  generalAuthLimiter,
  loginRateLimiter,
  passwordResetRateLimiter,
  registerRateLimiter,
  resendVerificationLimiter,
  sendOtpRateLimiter,
  verifyOtpRateLimiter,
} from '../middleware/rateLimiters.js';
import { requireCsrfToken } from '../middleware/security.js';
import {
  checkRegistrationAvailability,
  loginUser,
  logoutUser,
  registerDoctor,
  registerPatient,
  requestPasswordReset,
  resendPhoneOtpForUser,
  resendVerificationEmail,
  resetPasswordWithToken,
  sendPhoneOtpForUser,
  toPublicUserDto,
  verifyEmailToken,
  verifyPhoneOtpForUser,
} from '../services/authService.js';
import { getDevOnlyEmailOutbox } from '../services/emailService.js';
import { getDevOnlySmsOutbox } from '../services/smsService.js';
import {
  doctorRegisterSchema,
  forgotPasswordSchema,
  loginSchema,
  patientRegisterSchema,
  registerCheckSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  sendPhoneOtpSchema,
  verifyEmailSchema,
  verifyPhoneOtpSchema,
} from '../validation/authSchemas.js';

export const authRouter = Router();

authRouter.use(generalAuthLimiter);

authRouter.post('/register/check', registerRateLimiter, async (req, res, next) => {
  try {
    const input = registerCheckSchema.parse(req.body);
    const result = await checkRegistrationAvailability(input, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/supabase/sync', requireAuth, async (req, res) => {
  res.status(200).json({
    user: toPublicUserDto(req.authUser!),
    message: 'Supabase session synchronized.',
  });
});

authRouter.post('/register/patient', registerRateLimiter, async (req, res, next) => {
  try {
    const input = patientRegisterSchema.parse(req.body);
    const result = await registerPatient(input, req, res);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register/doctor', registerRateLimiter, async (req, res, next) => {
  try {
    const input = doctorRegisterSchema.parse(req.body);
    const result = await registerDoctor(input, req, res);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = await loginUser(input, req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, requireCsrfToken, async (req, res, next) => {
  try {
    const result = await logoutUser(req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', (req, res) => {
  if (!req.authUser || !req.authSession) {
    res.status(200).json({
      authenticated: false,
      user: null,
      csrfToken: null,
    });
    return;
  }

  res.status(200).json({
    authenticated: true,
    user: toPublicUserDto(req.authUser),
    csrfToken: req.authSession.csrfToken,
  });
});

authRouter.post('/verify-email', async (req, res, next) => {
  try {
    const input = verifyEmailSchema.parse(req.body);
    const result = await verifyEmailToken(input.token, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/resend-verification', resendVerificationLimiter, async (req, res, next) => {
  try {
    const input = resendVerificationSchema.parse(req.body);
    const result = await resendVerificationEmail(input.email, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/send-phone-otp',
  requireAuth,
  requireCsrfToken,
  sendOtpRateLimiter,
  async (req, res, next) => {
    try {
      const input = sendPhoneOtpSchema.parse(req.body ?? {});
      const result = await sendPhoneOtpForUser(
        { userId: req.authUser!.id, phone: input.phone },
        req
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/resend-phone-otp',
  requireAuth,
  requireCsrfToken,
  sendOtpRateLimiter,
  async (req, res, next) => {
    try {
      const input = sendPhoneOtpSchema.parse(req.body ?? {});
      const result = await resendPhoneOtpForUser(
        { userId: req.authUser!.id, phone: input.phone },
        req
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/verify-phone-otp',
  requireAuth,
  requireCsrfToken,
  verifyOtpRateLimiter,
  async (req, res, next) => {
    try {
      const input = verifyPhoneOtpSchema.parse(req.body);
      const result = await verifyPhoneOtpForUser(
        { userId: req.authUser!.id, otp: input.otp },
        req,
        res
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/forgot-password', passwordResetRateLimiter, async (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const result = await requestPasswordReset(input.email, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', passwordResetRateLimiter, async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const result = await resetPasswordWithToken(input, req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

// Explicitly labeled development-only inspection endpoint (never mounted in production)
if (env.NODE_ENV === 'development') {
  authRouter.get('/dev/outbox', (_req, res) => {
    res.status(200).json({
      devOnlyWarning:
        'DEVELOPMENT-ONLY OUTBOX: Exposed solely when NODE_ENV=development and external email/SMS providers are not configured.',
      emails: getDevOnlyEmailOutbox().map((item) => ({
        id: item.id,
        toMasked: item.toMasked,
        subject: item.subject,
        kind: item.kind,
        actionUrl: item.actionUrl,
        createdAt: item.createdAt,
        devOnlyNotice: item.devOnlyNotice,
      })),
      smsOtps: getDevOnlySmsOutbox().map((item) => ({
        id: item.id,
        phoneMasked: item.phoneMasked,
        otp: item.otp,
        createdAt: item.createdAt,
        devOnlyNotice: item.devOnlyNotice,
      })),
    });
  });
}
