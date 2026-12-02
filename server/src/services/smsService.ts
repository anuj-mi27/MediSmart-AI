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

const devMockSmsOutbox: DevMockSmsOtp[] = [];

export async function sendSmsOtp(params: {
  normalizedPhone: string;
  otp: string;
}): Promise<{ provider: 'twilio' | 'dev-mock' }> {
  if (env.SMS_PROVIDER === 'twilio') {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
      throw new AppError(
        503,
        'Verification SMS service credentials are missing on the server.',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }

    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      env.TWILIO_ACCOUNT_SID
    )}/Messages.json`;

    const authHeader = Buffer.from(
      `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
    ).toString('base64');

    const body = new URLSearchParams({
      To: params.normalizedPhone,
      From: env.TWILIO_FROM_NUMBER,
      Body: `Your MediSmart AI verification code is ${params.otp}. It expires in ${env.PHONE_OTP_TTL_MINUTES} minutes. Do not share this code.`,
    });

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      throw new AppError(
        503,
        'SMS verification service is temporarily unavailable. Please try again later.',
        'SMS_SERVICE_UNAVAILABLE'
      );
    }

    return { provider: 'twilio' };
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError(
      503,
      'SMS verification provider is not configured in production (set SMS_PROVIDER=twilio and Twilio credentials).',
      'SMS_SERVICE_UNAVAILABLE'
    );
  }

  devMockSmsOutbox.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    phoneMasked: maskPhone(params.normalizedPhone),
    normalizedPhone: params.normalizedPhone,
    otp: params.otp,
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
      )}. Code: ${params.otp}`
    );
  }

  return { provider: 'dev-mock' };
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
