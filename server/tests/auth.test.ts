import { AccountStatus, DoctorVerificationStatus, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Ensure test mode before importing app/env
process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox, getDevOnlyEmailOutbox } = await import(
  '../src/services/emailService.js'
);
const { clearDevOnlySmsOutbox, getDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'MediSmart!2026';

async function resetDatabase() {
  clearDevOnlyEmailOutbox();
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

function extractTokenFromOutboxUrl(actionUrl: string): string {
  const url = new URL(actionUrl);
  const token = url.searchParams.get('token');
  if (!token) throw new Error('Expected token in actionUrl');
  return token;
}

describe('MediSmart AI Phase 2 — Authentication, Verification & RBAC', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('registers a patient with hashed password, hashed verification token, and HttpOnly session', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register/patient').send({
      fullName: 'Alice Rivera',
      email: 'Alice.Rivera@Example.COM',
      phone: '+1 (555) 201-3344',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
      role: 'ADMIN', // Attempted privilege escalation from frontend must be ignored/rejected safely
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('PATIENT');
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.body.user.phoneVerified).toBe(false);
    expect(res.body.user.accountStatus).toBe('PENDING_VERIFICATION');
    expect(res.body.user.passwordHash).toBeUndefined();

    // Verify cookies are HttpOnly for session ID
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('medismart_sid=') && c.includes('HttpOnly'))).toBe(true);

    // Verify DB stores Argon2id hash and hashed verification token (not plaintext)
    const dbUser = await prisma.user.findUnique({
      where: { normalizedEmail: 'alice.rivera@example.com' },
      include: { verificationTokens: true },
    });
    expect(dbUser).not.toBeNull();
    expect(dbUser!.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(dbUser!.normalizedPhone).toBe('+15552013344');

    const outbox = getDevOnlyEmailOutbox();
    expect(outbox).toHaveLength(1);
    const rawToken = extractTokenFromOutboxUrl(outbox[0].actionUrl);
    expect(dbUser!.verificationTokens[0].tokenHash).not.toBe(rawToken);
  });

  it('prevents duplicate patient/doctor registration without revealing which field collided', async () => {
    await request(app).post('/api/auth/register/patient').send({
      fullName: 'Bob Patel',
      email: 'bob@example.com',
      phone: '+15553001122',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    // Duplicate normalized email
    const dupEmail = await request(app).post('/api/auth/register/patient').send({
      fullName: 'Bob Clone',
      email: 'BOB@example.com',
      phone: '+15559990000',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.error.message).not.toMatch(/email/i);

    // Duplicate normalized phone
    const dupPhone = await request(app).post('/api/auth/register/patient').send({
      fullName: 'Bob Phone Clone',
      email: 'bob.other@example.com',
      phone: '555-300-1122',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    expect(dupPhone.status).toBe(409);
    expect(dupPhone.body.error.message).not.toMatch(/phone/i);
  });

  it('registers a doctor with PENDING verificationStatus and denies doctor privileges', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register/doctor').send({
      fullName: 'Dr. Priya Nair',
      email: 'priya.nair@clinic.example',
      phone: '+15554005566',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      specialization: 'Endocrinology',
      qualification: 'MD, DM',
      medicalRegistrationNumber: 'MED-99201',
      experience: 12,
      clinicName: 'Chicago Specialty Suite',
      acceptTerms: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('DOCTOR');
    expect(res.body.user.doctorProfile.verificationStatus).toBe('PENDING');

    // Complete email and phone verification
    const rawToken = extractTokenFromOutboxUrl(getDevOnlyEmailOutbox()[0].actionUrl);
    const verifyEmailRes = await agent.post('/api/auth/verify-email').send({ token: rawToken });
    expect(verifyEmailRes.status).toBe(200);

    const csrfToken = res.body.csrfToken;
    await agent.post('/api/auth/send-phone-otp').set('X-CSRF-Token', csrfToken).send({});
    const otp = getDevOnlySmsOutbox()[0].otp;

    // Fetch updated CSRF token if rotated
    const meBeforeOtp = await agent.get('/api/auth/me');
    const otpRes = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', meBeforeOtp.body.csrfToken)
      .send({ otp });
    expect(otpRes.status).toBe(200);
    expect(otpRes.body.user.accountStatus).toBe('ACTIVE');
    expect(otpRes.body.user.doctorProfile.verificationStatus).toBe('PENDING');

    // Doctor privileges MUST still be blocked while verificationStatus === PENDING
    const docRoute = await agent.get('/api/protected/doctor');
    expect(docRoute.status).toBe(403);
    expect(docRoute.body.error.code).toBe('DOCTOR_VERIFICATION_PENDING');
  });

  it('enforces email verification token single-use and expiration', async () => {
    await request(app).post('/api/auth/register/patient').send({
      fullName: 'Clara Kim',
      email: 'clara@example.com',
      phone: '+15556007788',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    const rawToken = extractTokenFromOutboxUrl(getDevOnlyEmailOutbox()[0].actionUrl);

    // First verification succeeds
    const okRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.emailVerified).toBe(true);

    // Token reuse fails
    const reuseRes = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(reuseRes.status).toBe(400);
    expect(reuseRes.body.error.code).toBe('TOKEN_ALREADY_USED');

    // Resend for another unverified user & test expiration
    await request(app).post('/api/auth/register/patient').send({
      fullName: 'Dan West',
      email: 'dan@example.com',
      phone: '+15556007799',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    await request(app).post('/api/auth/resend-verification').send({ email: 'dan@example.com' });
    const latestToken = extractTokenFromOutboxUrl(getDevOnlyEmailOutbox()[0].actionUrl);

    // Expire token in DB
    await prisma.verificationToken.updateMany({
      where: { usedAt: null },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(app).post('/api/auth/verify-email').send({ token: latestToken });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('enforces phone OTP hashing, expiration, and attempt limits', async () => {
    const agent = request.agent(app);
    const regRes = await agent.post('/api/auth/register/patient').send({
      fullName: 'Elena Vance',
      email: 'elena.v@example.com',
      phone: '+15557008899',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    const csrfToken = regRes.body.csrfToken;

    // CSRF required on send-phone-otp
    const noCsrf = await agent.post('/api/auth/send-phone-otp').send({});
    expect(noCsrf.status).toBe(403);

    const sendRes = await agent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(sendRes.status).toBe(200);

    const realOtp = getDevOnlySmsOutbox()[0].otp;
    const dbOtp = await prisma.phoneVerification.findFirst({ orderBy: { createdAt: 'desc' } });
    expect(dbOtp).not.toBeNull();
    expect(dbOtp!.otpHash).not.toBe(realOtp);

    // Exhaust 5 failed attempts
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) {
      const bad = await agent
        .post('/api/auth/verify-phone-otp')
        .set('X-CSRF-Token', csrfToken)
        .send({ otp: wrongOtp });
      expect(bad.status).toBe(400);
    }

    const fifthBad = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ otp: wrongOtp });
    expect(fifthBad.status).toBe(429);
    expect(fifthBad.body.error.code).toBe('OTP_MAX_ATTEMPTS');

    // Request a fresh OTP and test expiration
    await agent.post('/api/auth/send-phone-otp').set('X-CSRF-Token', csrfToken).send({});
    const freshOtp = getDevOnlySmsOutbox()[0].otp;
    await prisma.phoneVerification.updateMany({
      where: { invalidatedAt: null, verifiedAt: null },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredOtpRes = await agent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ otp: freshOtp });
    expect(expiredOtpRes.status).toBe(400);
    expect(expiredOtpRes.body.error.code).toBe('OTP_EXPIRED');
  });

  it('handles login, generic failures, logout, session expiration, and password reset session revocation', async () => {
    // Register & verify patient
    const agent = request.agent(app);
    await agent.post('/api/auth/register/patient').send({
      fullName: 'Frank Miller',
      email: 'frank@example.com',
      phone: '+15558112233',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    // Generic error for unknown email & wrong password
    const unknownRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: STRONG_PW,
    });
    const wrongPwRes = await request(app).post('/api/auth/login').send({
      email: 'frank@example.com',
      password: 'WrongPassword!123',
    });
    expect(unknownRes.status).toBe(401);
    expect(wrongPwRes.status).toBe(401);
    expect(unknownRes.body.error.message).toBe(wrongPwRes.body.error.message);

    // Logout revokes session
    const me = await agent.get('/api/auth/me');
    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', me.body.csrfToken)
      .send({});
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.body.authenticated).toBe(false);

    // Login again and test password reset invalidates active sessions
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'frank@example.com',
      password: STRONG_PW,
    });
    expect(loginRes.status).toBe(200);

    await request(app).post('/api/auth/forgot-password').send({ email: 'frank@example.com' });
    const resetToken = extractTokenFromOutboxUrl(getDevOnlyEmailOutbox()[0].actionUrl);

    const newPw = 'NewStrongPass!99';
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: newPw,
      confirmPassword: newPw,
    });
    expect(resetRes.status).toBe(200);

    // Previous agent session must be revoked after password reset
    const meAfterReset = await agent.get('/api/auth/me');
    expect(meAfterReset.body.authenticated).toBe(false);

    // Reset token cannot be reused
    const reuseReset = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: newPw,
      confirmPassword: newPw,
    });
    expect(reuseReset.status).toBe(400);

    // Old password fails, new password succeeds
    const oldPwLogin = await agent.post('/api/auth/login').send({
      email: 'frank@example.com',
      password: STRONG_PW,
    });
    expect(oldPwLogin.status).toBe(401);

    const newPwLogin = await agent.post('/api/auth/login').send({
      email: 'frank@example.com',
      password: newPw,
    });
    expect(newPwLogin.status).toBe(200);

    // Simulate session expiration in DB
    await prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredSessionMe = await agent.get('/api/auth/me');
    expect(expiredSessionMe.body.authenticated).toBe(false);
  });

  it('enforces unverified account restrictions, account status restrictions, and strict RBAC', async () => {
    const patientAgent = request.agent(app);
    await patientAgent.post('/api/auth/register/patient').send({
      fullName: 'Grace Hopper',
      email: 'grace@example.com',
      phone: '+15559112233',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });

    // Unverified patient blocked from protected patient route
    const unverifiedRes = await patientAgent.get('/api/protected/patient');
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('ACCOUNT_VERIFICATION_REQUIRED');

    // Verify email + phone
    const emailToken = extractTokenFromOutboxUrl(getDevOnlyEmailOutbox()[0].actionUrl);
    await patientAgent.post('/api/auth/verify-email').send({ token: emailToken });
    const me = await patientAgent.get('/api/auth/me');
    await patientAgent
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', me.body.csrfToken)
      .send({});
    const otp = getDevOnlySmsOutbox()[0].otp;
    const otpVerifyRes = await patientAgent
      .post('/api/auth/verify-phone-otp')
      .set('X-CSRF-Token', me.body.csrfToken)
      .send({ otp });
    expect(otpVerifyRes.status).toBe(200);
    expect(otpVerifyRes.body.csrfToken).toBeTruthy();

    // Logout using rotated CSRF token after phone OTP verification must succeed
    const logoutAfterRotate = await patientAgent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', otpVerifyRes.body.csrfToken)
      .send({});
    expect(logoutAfterRotate.status).toBe(200);

    // Re-login to verify RBAC checks
    await patientAgent.post('/api/auth/login').send({
      email: 'grace@example.com',
      password: STRONG_PW,
    });

    // Verified patient allowed on /patient, denied on /doctor and /admin
    const patOk = await patientAgent.get('/api/protected/patient');
    expect(patOk.status).toBe(200);

    const patDoc = await patientAgent.get('/api/protected/doctor');
    expect(patDoc.status).toBe(403);

    const patAdmin = await patientAgent.get('/api/protected/admin');
    expect(patAdmin.status).toBe(403);

    // Suspended account blocked from login and existing session
    await prisma.user.update({
      where: { normalizedEmail: 'grace@example.com' },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const suspendedSession = await patientAgent.get('/api/protected/patient');
    expect(suspendedSession.status).toBe(401);

    const suspendedLogin = await request(app).post('/api/auth/login').send({
      email: 'grace@example.com',
      password: STRONG_PW,
    });
    expect(suspendedLogin.status).toBe(403);

    // Seeded/active ADMIN can access /admin but not /patient or /doctor
    const adminPasswordHash = await hashPassword(STRONG_PW);
    await prisma.user.create({
      data: {
        fullName: 'System Admin',
        email: 'admin@medismart-ai.example',
        normalizedEmail: 'admin@medismart-ai.example',
        phone: '+15550009999',
        normalizedPhone: '+15550009999',
        passwordHash: adminPasswordHash,
        role: Role.ADMIN,
        emailVerified: true,
        phoneVerified: true,
        accountStatus: AccountStatus.ACTIVE,
        termsAcceptedAt: new Date(),
      },
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      email: 'admin@medismart-ai.example',
      password: STRONG_PW,
    });

    const adminOk = await adminAgent.get('/api/protected/admin');
    expect(adminOk.status).toBe(200);
    const adminOnPatient = await adminAgent.get('/api/protected/patient');
    expect(adminOnPatient.status).toBe(403);

    // Verified Doctor can access /doctor once admin-verified
    const docHash = await hashPassword(STRONG_PW);
    await prisma.user.create({
      data: {
        fullName: 'Dr. Verified',
        email: 'verified.doc@medismart-ai.example',
        normalizedEmail: 'verified.doc@medismart-ai.example',
        phone: '+15550008888',
        normalizedPhone: '+15550008888',
        passwordHash: docHash,
        role: Role.DOCTOR,
        emailVerified: true,
        phoneVerified: true,
        accountStatus: AccountStatus.ACTIVE,
        termsAcceptedAt: new Date(),
        doctorProfile: {
          create: {
            specialization: 'Cardiology',
            qualification: 'MD, FACC',
            medicalRegistrationNumber: 'MED-VERIFIED-1',
            experience: 15,
            verificationStatus: DoctorVerificationStatus.VERIFIED,
          },
        },
      },
    });

    const docAgent = request.agent(app);
    await docAgent.post('/api/auth/login').send({
      email: 'verified.doc@medismart-ai.example',
      password: STRONG_PW,
    });
    expect((await docAgent.get('/api/protected/doctor')).status).toBe(200);
    expect((await docAgent.get('/api/protected/admin')).status).toBe(403);
  });

  it('enforces rate limiting on sensitive auth endpoints', async () => {
    // Test resend-verification limiter (testMax = 8)
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await request(app)
        .post('/api/auth/resend-verification')
        .send({ email: 'ratelimit@example.com' });
      if (res.status === 429) {
        hit429 = true;
        expect(res.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  it('supports Supabase Auth user registration without SMTP or duplicate passwordHash and checks availability', async () => {
    const supabaseUuid = '11111111-2222-4333-8444-555555555555';

    const checkRes = await request(app).post('/api/auth/register/check').send({
      email: 'supabase.patient@example.com',
      phone: '+1 (555) 888-9900',
    });
    expect(checkRes.status).toBe(200);
    expect(checkRes.body.available).toBe(true);

    const regRes = await request(app).post('/api/auth/register/patient').send({
      fullName: 'Supabase Patient',
      email: 'supabase.patient@example.com',
      phone: '+1 (555) 888-9900',
      supabaseUserId: supabaseUuid,
      acceptTerms: true,
      role: 'ADMIN', // Privilege escalation must be ignored
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('PATIENT');
    expect(regRes.body.user.emailVerified).toBe(false);
    expect(regRes.body.user.accountStatus).toBe('PENDING_VERIFICATION');

    const dbUser = await prisma.user.findUnique({
      where: { supabaseUserId: supabaseUuid },
    });
    expect(dbUser).not.toBeNull();
    expect(dbUser!.passwordHash).toBeNull();

    // Subsequent availability check must report 409 conflict
    const conflictRes = await request(app).post('/api/auth/register/check').send({
      email: 'other@example.com',
      phone: '+1 (555) 888-9900',
    });
    expect(conflictRes.status).toBe(409);
  });

  it('requires authentication on phone OTP endpoints, normalizes Indian numbers, and prevents phone hijacking', async () => {
    const unauthSend = await request(app).post('/api/auth/send-phone-otp').send({});
    expect(unauthSend.status).toBe(401);
    expect(unauthSend.body.error.code).toBe('UNAUTHORIZED');

    const unauthVerify = await request(app).post('/api/auth/verify-phone-otp').send({ otp: '123456' });
    expect(unauthVerify.status).toBe(401);

    const agentA = request.agent(app);
    const regA = await agentA.post('/api/auth/register/patient').send({
      fullName: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      phone: '07240906639',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    expect(regA.status).toBe(201);
    expect(regA.body.user.phone).toBe('+917240906639');

    const agentB = request.agent(app);
    const regB = await agentB.post('/api/auth/register/patient').send({
      fullName: 'Priya Nair',
      email: 'priya.nair@example.com',
      phone: '+91 9876543210',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      acceptTerms: true,
    });
    expect(regB.status).toBe(201);

    // User B cannot send OTP to User A's phone number
    const hijackRes = await agentB
      .post('/api/auth/send-phone-otp')
      .set('X-CSRF-Token', regB.body.csrfToken)
      .send({ phone: '+917240906639' });
    expect(hijackRes.status).toBe(409);
    expect(hijackRes.body.error.code).toBe('PHONE_UNAVAILABLE');
  });
});
