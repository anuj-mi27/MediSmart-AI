import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { prisma } = await import('../src/config/prisma.js');
const {
  Fast2SMSProvider,
  clearDevOnlySmsOutbox,
  extractIndian10DigitMobile,
  setSmsProviderForTests,
} = await import('../src/services/smsService.js');

const app = createApp();
const STRONG_PW = 'MediSmart!2026';

async function resetDatabase() {
  clearDevOnlySmsOutbox();
  await prisma.auditLog.deleteMany();
  await prisma.adminNotification.deleteMany();
  await prisma.doctorNotification.deleteMany();
  await prisma.patientNotification.deleteMany();
  await prisma.patientReminder.deleteMany();
  await prisma.consultationNote.deleteMany();
  await prisma.medicalRecord.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.doctorVerificationDocument.deleteMany();
  await prisma.adminProfile.deleteMany();
  await prisma.patientProfile.deleteMany();
  await prisma.session.deleteMany();
  await prisma.passwordReset.deleteMany();
  await prisma.phoneVerification.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.doctorProfile.deleteMany();
  await prisma.user.deleteMany();
}

describe('MediSmart AI — Fast2SMS Smart OTP Provider & Integration', () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = env.FAST2SMS_API_KEY;
  const originalOtpId = env.FAST2SMS_OTP_ID;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    env.FAST2SMS_API_KEY = 'test_fast2sms_api_key';
    env.FAST2SMS_OTP_ID = 'test_otp_template_id';
  });

  afterEach(() => {
    setSmsProviderForTests(null);
    globalThis.fetch = originalFetch;
    env.FAST2SMS_API_KEY = originalApiKey;
    env.FAST2SMS_OTP_ID = originalOtpId;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('extracts valid 10-digit Indian mobile numbers and rejects non-Indian/invalid numbers', () => {
    expect(extractIndian10DigitMobile('+919876543210')).toBe('9876543210');
    expect(extractIndian10DigitMobile('07240906639')).toBe('7240906639');
    expect(extractIndian10DigitMobile('918888777766')).toBe('8888777766');
    expect(() => extractIndian10DigitMobile('+15552013344')).toThrow(
      /10-digit Indian mobile number/i
    );
    expect(() => extractIndian10DigitMobile('+911234567890')).toThrow(
      /10-digit Indian mobile number/i
    );
  });

  it('sends, resends, and verifies OTP via Fast2SMS Smart OTP endpoints (mocked)', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.authorization).toBe('test_fast2sms_api_key');

      if (target.endsWith('/dev/otp/send')) {
        const body = JSON.parse(String(init?.body));
        expect(body.mobile).toBe('9876543210');
        expect(body.otp_id).toBe('test_otp_template_id');
        expect(body.otp_length).toBe(6);
        return new Response(
          JSON.stringify({
            return: true,
            status_code: 200,
            request_id: 'req_send_123',
            message: 'OTP sent successfully',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (target.endsWith('/dev/otp/resend')) {
        const body = JSON.parse(String(init?.body));
        expect(body.mobile).toBe('9876543210');
        return new Response(
          JSON.stringify({
            return: true,
            status_code: 200,
            request_id: 'req_resend_456',
            message: 'OTP resent successfully',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (target.endsWith('/dev/otp/verify')) {
        const body = JSON.parse(String(init?.body));
        const ok = body.mobile === '9876543210' && body.otp === '654321';
        return new Response(
          JSON.stringify({
            return: ok,
            status_code: ok ? 200 : 400,
            message: ok ? 'OTP verified successfully' : 'Invalid OTP',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected URL: ${target}`);
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;
    setSmsProviderForTests(new Fast2SMSProvider());

    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register/patient').send({
      fullName: 'Rohan Verma',
      email: 'rohan.verma@example.com',
      phone: '+91 98765 43210',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    expect(reg.status).toBe(201);
    const csrfToken = reg.body.csrfToken;

    const sendRes = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.cooldownSeconds).toBe(60);

    const resendRes = await agent
      .post('/api/auth/resend-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(resendRes.status).toBe(200);

    // Incorrect OTP must NOT verify phone
    const badVerify = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ otp: '111111' });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('OTP_INVALID');

    // Correct OTP verifies phone
    const goodVerify = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ otp: '654321' });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.user.phoneVerified).toBe(true);
  });

  it('handles insufficient wallet balance, rate limits, timeouts, and expired OTPs from Fast2SMS', async () => {
    const provider = new Fast2SMSProvider();
    setSmsProviderForTests(provider);

    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register/patient').send({
      fullName: 'Meera Iyer',
      email: 'meera.iyer@example.com',
      phone: '+91 91234 56789',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    const csrfToken = reg.body.csrfToken;

    // 1. Insufficient wallet balance (HTTP 200 with return: false, status_code: 412)
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          return: false,
          status_code: 412,
          message: 'Insufficient wallet balance',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const walletRes = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(walletRes.status).toBe(503);
    expect(walletRes.body.error.code).toBe('SMS_WALLET_INSUFFICIENT');

    // Failed send must roll back the pending PhoneVerification record
    const pendingCount = await prisma.phoneVerification.count({
      where: { userId: reg.body.user.id },
    });
    expect(pendingCount).toBe(0);

    // 2. Provider timeout
    globalThis.fetch = vi.fn(async () => {
      const err = new Error('The operation was aborted due to timeout');
      err.name = 'TimeoutError';
      throw err;
    }) as unknown as typeof fetch;

    const timeoutRes = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe('SMS_PROVIDER_TIMEOUT');

    // 3. Provider rate limit
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          return: false,
          status_code: 429,
          message: 'Too many requests, spam detected',
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const rateRes = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(rateRes.status).toBe(429);
    expect(rateRes.body.error.code).toBe('OTP_PROVIDER_RATE_LIMIT');

    // 4. Send succeeds, then Fast2SMS reports OTP expired on verify
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/dev/otp/send')) {
        return new Response(
          JSON.stringify({ return: true, status_code: 200, request_id: 'req_ok' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ return: false, status_code: 400, message: 'OTP expired' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const okSend = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(okSend.status).toBe(200);

    const expiredVerify = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ otp: '123456' });
    expect(expiredVerify.status).toBe(400);
    expect(expiredVerify.body.error.code).toBe('OTP_EXPIRED');
  });
});
