import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';
import { maskPhone } from '../utils/normalize.js';

export interface DevMockSmsOtp {
  id: string;
  phoneMasked: string;
  normalizedPhone: string;
  otp: string;
  createdAt: string;
  devOnlyNotice: string;
}

export interface SendOtpParams {
  normalizedPhone: string;
  otp?: string;
}

export interface SendOtpResult {
  provider: 'fast2sms' | 'dev-mock';
  requestId?: string;
}

export interface VerifyOtpParams {
  normalizedPhone: string;
  otp: string;
  verifyLocalOtp?: () => Promise<boolean> | boolean;
}

export interface VerifyOtpResult {
  verified: boolean;
  reason?: 'INVALID_OTP' | 'OTP_EXPIRED';
  message?: string;
}

export interface SMSProvider {
  readonly name: 'fast2sms' | 'dev-mock';
  sendOTP(params: SendOtpParams): Promise<SendOtpResult>;
  verifyOTP(params: VerifyOtpParams): Promise<VerifyOtpResult>;
  resendOTP(params: SendOtpParams): Promise<SendOtpResult>;
}

interface Fast2SMSResponsePayload {
  return?: boolean;
  status_code?: number;
  request_id?: string;
  message?: string | string[];
}

const FAST2SMS_BASE_URL = 'https://www.fast2sms.com/dev/otp';
const devMockSmsOutbox: DevMockSmsOtp[] = [];

export function extractIndian10DigitMobile(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  throw new AppError(
    400,
    'Fast2SMS Smart OTP requires a valid 10-digit Indian mobile number (+91).',
    'INVALID_PHONE_NUMBER'
  );
}

function extractFast2SMSMessage(payload: Fast2SMSResponsePayload | null): string {
  if (!payload?.message) return '';
  return Array.isArray(payload.message) ? payload.message.join(' ') : String(payload.message);
}

function mapFast2SMSError(
  status: number,
  payload: Fast2SMSResponsePayload | null,
  fallbackMessage: string
): AppError {
  const rawMessage = extractFast2SMSMessage(payload);
  const lower = rawMessage.toLowerCase();
  const code = payload?.status_code ?? status;

  if (
    lower.includes('balance') ||
    lower.includes('insufficient') ||
    lower.includes('wallet') ||
    code === 412
  ) {
    return new AppError(
      503,
      'SMS verification service is temporarily unavailable. Please try again later.',
      'SMS_WALLET_INSUFFICIENT'
    );
  }

  if (
    status === 429 ||
    code === 429 ||
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('spam')
  ) {
    return new AppError(
      429,
      'Too many OTP requests. Please wait a moment before trying again.',
      'OTP_PROVIDER_RATE_LIMIT'
    );
  }

  if (lower.includes('invalid number') || lower.includes('mobile') || lower.includes('invalid phone')) {
    return new AppError(
      400,
      'Please enter a valid 10-digit Indian mobile number.',
      'INVALID_PHONE_NUMBER'
    );
  }

  if (lower.includes('authorization') || status === 401 || status === 403) {
    return new AppError(
      503,
      'SMS verification provider authentication failed on the server.',
      'SMS_SERVICE_UNAVAILABLE'
    );
  }

  return new AppError(503, fallbackMessage, 'SMS_SERVICE_UNAVAILABLE');
}

export class Fast2SMSProvider implements SMSProvider {
  public readonly name = 'fast2sms' as const;

  private ensureConfigured(): { apiKey: string; otpId: string } {
    const apiKey = env.FAST2SMS_API_KEY.trim();
    const otpId = env.FAST2SMS_OTP_ID.trim();
    if (!apiKey || !otpId) {
      throw new AppError(
        503,
        'Fast2SMS Smart OTP credentials are not configured on the server (FAST2SMS_API_KEY, FAST2SMS_OTP_ID).',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }
    return { apiKey, otpId };
  }

  private async postJson(
    endpointPath: '/send' | '/verify' | '/resend',
    body: Record<string, unknown>,
    apiKey: string
  ): Promise<{ status: number; ok: boolean; payload: Fast2SMSResponsePayload | null }> {
    let response: Response;
    try {
      response = await fetch(`${FAST2SMS_BASE_URL}${endpointPath}`, {
        method: 'POST',
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(env.FAST2SMS_TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
        throw new AppError(
          504,
          'SMS verification service timed out. Please try again.',
          'SMS_PROVIDER_TIMEOUT'
        );
      }
      throw new AppError(
        503,
        'Unable to reach SMS verification service. Please try again later.',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }

    let payload: Fast2SMSResponsePayload | null = null;
    try {
      payload = (await response.json()) as Fast2SMSResponsePayload;
    } catch {
      payload = null;
    }

    return { status: response.status, ok: response.ok, payload };
  }

  async sendOTP(params: SendOtpParams): Promise<SendOtpResult> {
    const { apiKey, otpId } = this.ensureConfigured();
    const mobile = extractIndian10DigitMobile(params.normalizedPhone);

    const { status, ok, payload } = await this.postJson(
      '/send',
      {
        mobile,
        otp_id: otpId,
        otp_length: 6,
        otp_expiry: env.PHONE_OTP_TTL_MINUTES,
      },
      apiKey
    );

    if (!ok || payload?.return !== true) {
      throw mapFast2SMSError(
        status,
        payload,
        'SMS verification service is temporarily unavailable. Please try again later.'
      );
    }

    return {
      provider: 'fast2sms',
      requestId: payload.request_id,
    };
  }

  async verifyOTP(params: VerifyOtpParams): Promise<VerifyOtpResult> {
    const apiKey = env.FAST2SMS_API_KEY.trim();
    if (!apiKey) {
      throw new AppError(
        503,
        'Fast2SMS Smart OTP credentials are not configured on the server.',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }

    const mobile = extractIndian10DigitMobile(params.normalizedPhone);
    const { status, ok, payload } = await this.postJson(
      '/verify',
      {
        mobile,
        otp: params.otp.trim(),
      },
      apiKey
    );

    if (ok && payload?.return === true) {
      return { verified: true };
    }

    const msg = extractFast2SMSMessage(payload);
    const lower = msg.toLowerCase();

    if (lower.includes('expired')) {
      return {
        verified: false,
        reason: 'OTP_EXPIRED',
        message: 'Verification code has expired. Please request a new OTP.',
      };
    }

    if (
      lower.includes('invalid otp') ||
      lower.includes('incorrect') ||
      lower.includes('mismatch') ||
      lower.includes('not match') ||
      lower.includes('no active') ||
      status === 400
    ) {
      return {
        verified: false,
        reason: 'INVALID_OTP',
        message: msg || 'Invalid verification code.',
      };
    }

    throw mapFast2SMSError(
      status,
      payload,
      'Unable to verify OTP with SMS provider right now. Please try again.'
    );
  }

  async resendOTP(params: SendOtpParams): Promise<SendOtpResult> {
    const { apiKey } = this.ensureConfigured();
    const mobile = extractIndian10DigitMobile(params.normalizedPhone);

    const { status, ok, payload } = await this.postJson('/resend', { mobile }, apiKey);

    if (ok && payload?.return === true) {
      return {
        provider: 'fast2sms',
        requestId: payload.request_id,
      };
    }

    const msg = extractFast2SMSMessage(payload).toLowerCase();
    // If Fast2SMS's 10-minute resend window expired or no active OTP exists, issue a fresh Smart OTP
    if (msg.includes('expired') || msg.includes('not found') || msg.includes('no active')) {
      return this.sendOTP(params);
    }

    throw mapFast2SMSError(
      status,
      payload,
      'Unable to resend verification OTP right now. Please try again later.'
    );
  }
}

export class DevMockSMSProvider implements SMSProvider {
  public readonly name = 'dev-mock' as const;

  async sendOTP(params: SendOtpParams): Promise<SendOtpResult> {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        503,
        'SMS verification provider is not configured in production (set SMS_PROVIDER=fast2sms, FAST2SMS_API_KEY, and FAST2SMS_OTP_ID).',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }

    const otp = params.otp ?? '000000';
    devMockSmsOutbox.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      phoneMasked: maskPhone(params.normalizedPhone),
      normalizedPhone: params.normalizedPhone,
      otp,
      createdAt: new Date().toISOString(),
      devOnlyNotice: 'DEVELOPMENT-ONLY MOCK SMS OTP PROVIDER (DO NOT USE IN PRODUCTION)',
    });

    if (devMockSmsOutbox.length > 25) {
      devMockSmsOutbox.length = 25;
    }

    if (env.NODE_ENV === 'development') {
      console.info(
        `[DEV-ONLY SMS MOCK] Generated verification OTP for ${maskPhone(
          params.normalizedPhone
        )}. Code: ${otp}`
      );
    }

    return { provider: 'dev-mock' };
  }

  async verifyOTP(params: VerifyOtpParams): Promise<VerifyOtpResult> {
    const ok = params.verifyLocalOtp ? await params.verifyLocalOtp() : false;
    return ok ? { verified: true } : { verified: false, reason: 'INVALID_OTP' };
  }

  async resendOTP(params: SendOtpParams): Promise<SendOtpResult> {
    return this.sendOTP(params);
  }
}

let testOverrideProvider: SMSProvider | null = null;

export function setSmsProviderForTests(provider: SMSProvider | null): void {
  testOverrideProvider = provider;
}

export function getSmsProvider(): SMSProvider {
  if (testOverrideProvider && env.NODE_ENV === 'test') {
    return testOverrideProvider;
  }
  if (env.SMS_PROVIDER === 'fast2sms') {
    return new Fast2SMSProvider();
  }
  return new DevMockSMSProvider();
}

export async function sendSmsOtp(params: SendOtpParams): Promise<SendOtpResult> {
  return getSmsProvider().sendOTP(params);
}

export async function verifySmsOtp(params: VerifyOtpParams): Promise<VerifyOtpResult> {
  return getSmsProvider().verifyOTP(params);
}

export async function resendSmsOtp(params: SendOtpParams): Promise<SendOtpResult> {
  return getSmsProvider().resendOTP(params);
}

export function getDevOnlySmsOutbox(): DevMockSmsOtp[] {
  if (env.NODE_ENV === 'production') {
    return [];
  }
  return devMockSmsOutbox;
}

export function clearDevOnlySmsOutbox(): void {
  devMockSmsOutbox.length = 0;
}
