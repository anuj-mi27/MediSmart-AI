import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const nonEmptySecret = z.string().min(32, 'Secret must be at least 32 characters');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_ORIGIN: z.string().optional().default(''),
  CORS_ORIGINS: z.string().optional().default(''),
  DATABASE_URL: z.string().optional().default(''),

  SESSION_SECRET: z.string().optional().default(''),
  TOKEN_HMAC_SECRET: z.string().optional().default(''),

  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(24),
  SESSION_ROTATE_MINUTES: z.coerce.number().int().positive().default(15),
  EMAIL_VERIFICATION_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(20),
  CROSS_SITE_COOKIES: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('MediSmart AI <no-reply@medismart-ai.example>'),

  // AI Health Assistant Provider Configuration (Backend-only secrets)
  AI_PROVIDER: z
    .string()
    .optional()
    .default('gemini')
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(['gemini', 'openai', 'anthropic'])),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().optional().default('gemini-3.5-flash-lite'),
  AI_BASE_URL: z.string().optional().default(''),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(100).max(4096).default(1200),

  // Supabase Auth & Private Storage Configuration
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_PUBLISHABLE_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().optional().default('medical-reports'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment configuration validation failed.');
}

const raw = parsed.data;

const vercelProductionOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
  : '';
const vercelDeploymentOrigin = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL.trim()}`
  : '';
const vercelBranchOrigin = process.env.VERCEL_BRANCH_URL
  ? `https://${process.env.VERCEL_BRANCH_URL.trim()}`
  : '';

const resolvedAppOrigin = (
  raw.APP_ORIGIN.trim() ||
  vercelProductionOrigin ||
  vercelDeploymentOrigin ||
  'http://localhost:5173'
).replace(/\/+$/, '');

const resolvedSupabaseUrl = (
  raw.SUPABASE_URL.trim() ||
  process.env.VITE_SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  ''
).replace(/\/+$/, '');

const resolvedSupabaseAnonKey = (
  raw.SUPABASE_ANON_KEY.trim() ||
  raw.SUPABASE_PUBLISHABLE_KEY.trim() ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  ''
);

const resolvedAiApiKey =
  raw.AI_API_KEY.trim() ||
  (raw.AI_PROVIDER === 'gemini'
    ? process.env.GEMINI_API_KEY?.trim()
    : raw.AI_PROVIDER === 'openai'
      ? process.env.OPENAI_API_KEY?.trim()
      : process.env.ANTHROPIC_API_KEY?.trim()) ||
  '';

const OBSOLETE_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

const trimmedAiModel = raw.AI_MODEL.trim().replace(/^models\//i, '');
const resolvedAiModel =
  raw.AI_PROVIDER === 'gemini' && (!trimmedAiModel || OBSOLETE_GEMINI_MODELS.has(trimmedAiModel))
    ? 'gemini-3.5-flash-lite'
    : trimmedAiModel;

export const env = {
  ...raw,
  AI_API_KEY: resolvedAiApiKey,
  AI_MODEL: resolvedAiModel,
  APP_ORIGIN: resolvedAppOrigin,
  CORS_ORIGINS: raw.CORS_ORIGINS.trim() || resolvedAppOrigin,
  SUPABASE_URL: resolvedSupabaseUrl,
  SUPABASE_ANON_KEY: resolvedSupabaseAnonKey,
};

export const missingCriticalEnvVars: string[] = [];

if (!env.DATABASE_URL.trim()) {
  missingCriticalEnvVars.push('DATABASE_URL');
}
if (!nonEmptySecret.safeParse(env.SESSION_SECRET).success) {
  missingCriticalEnvVars.push('SESSION_SECRET (min 32 chars)');
}
if (!nonEmptySecret.safeParse(env.TOKEN_HMAC_SECRET).success) {
  missingCriticalEnvVars.push('TOKEN_HMAC_SECRET (min 32 chars)');
}

if (missingCriticalEnvVars.length > 0) {
  console.error(
    `[env] Missing required backend environment variables: ${missingCriticalEnvVars.join(', ')}`
  );
}

export const allowedCorsOrigins = Array.from(
  new Set(
    [
      ...env.CORS_ORIGINS.split(',').map((o) => o.trim().replace(/\/+$/, '')),
      env.APP_ORIGIN,
      vercelProductionOrigin,
      vercelDeploymentOrigin,
      vercelBranchOrigin,
      ...(env.NODE_ENV !== 'production' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : []),
    ].filter(Boolean)
  )
);
