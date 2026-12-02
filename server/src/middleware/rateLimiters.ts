import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const isTest = env.NODE_ENV === 'test';

function createLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  testMax?: number;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    max: isTest ? (options.testMax ?? options.max) : options.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: options.message,
        },
      });
    },
  });
}

export const generalAuthLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 120,
  testMax: 1000,
  message: 'Too many authentication requests. Please wait a moment and try again.',
});

export const loginRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  testMax: 20,
  message: 'Too many sign-in attempts. Please wait 15 minutes before trying again.',
});

export const registerRateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  testMax: 50,
  message: 'Too many registration attempts from this IP. Please try again later.',
});

export const resendVerificationLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  testMax: 8,
  message: 'Too many verification email requests. Please wait before resending.',
});

export const sendOtpRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  testMax: 10,
  message: 'Too many OTP requests. Please wait before requesting another code.',
});

export const verifyOtpRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  testMax: 20,
  message: 'Too many OTP verification attempts. Please wait and try again.',
});

export const passwordResetRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  testMax: 10,
  message: 'Too many password reset requests. Please wait before trying again.',
});

export const recordUploadRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  testMax: 200,
  message: 'Too many document upload attempts. Please wait a moment and try again.',
});

export const recordDownloadRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 120,
  testMax: 500,
  message: 'Too many document download requests. Please wait a moment and try again.',
});

export const aiChatRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = (req as { authUser?: { id?: string } }).authUser?.id;
    return userId ? `ai-user:${userId}` : `ai-ip:${req.ip ?? 'unknown'}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'AI_RATE_LIMIT_EXCEEDED',
        message:
          'You have reached the temporary message limit for AI consultations. Please wait a few minutes before sending more questions.',
      },
    });
  },
});
