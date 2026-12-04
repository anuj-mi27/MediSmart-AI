import {
  AccountStatus,
  AppointmentStatus,
  MedicalRecordCategory,
  Role,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'AiAssistant!2026';

async function resetDatabase() {
  clearDevOnlyEmailOutbox();
  await prisma.auditLog.deleteMany();
  await prisma.adminNotification.deleteMany();
  await prisma.doctorNotification.deleteMany();
  await prisma.patientNotification.deleteMany();
  await prisma.aIMessage.deleteMany();
  await prisma.aIConversation.deleteMany();
  await prisma.patientReminder.deleteMany();
  await prisma.consultationNote.deleteMany();
  await prisma.recordAccessPermission.deleteMany();
  await prisma.medicalRecord.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.doctorAvailabilityOverride.deleteMany();
  await prisma.doctorAvailability.deleteMany();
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

async function createAndLoginUser(params: {
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  verified?: boolean;
}) {
  const passwordHash = await hashPassword(STRONG_PW);
  const verified = params.verified ?? true;
  const user = await prisma.user.create({
    data: {
      fullName: params.fullName,
      email: params.email,
      normalizedEmail: params.email.toLowerCase(),
      phone: params.phone,
      normalizedPhone: params.phone,
      passwordHash,
      role: params.role,
      emailVerified: verified,
      phoneVerified: verified,
      accountStatus: verified ? AccountStatus.ACTIVE : AccountStatus.PENDING_VERIFICATION,
      termsAcceptedAt: new Date(),
      ...(params.role === Role.PATIENT
        ? { patientProfile: { create: { address: 'Secret Home Address 777' } } }
        : {}),
      ...(params.role === Role.ADMIN ? { adminProfile: { create: {} } } : {}),
      ...(params.role === Role.DOCTOR
        ? {
            doctorProfile: {
              create: {
                specialization: 'Internal Medicine',
                qualification: 'MD',
                medicalRegistrationNumber: `REG-AI-${Date.now()}-${Math.random()}`,
                experience: 9,
              },
            },
          }
        : {}),
    },
  });

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({
    email: params.email,
    password: STRONG_PW,
  });
  expect(loginRes.status).toBe(200);
  return { user, agent, csrf: loginRes.body.csrfToken as string };
}

describe('MediSmart AI Phase 8 — AI Health Assistant & Safety Controls', () => {
  const originalAiConfig = {
    provider: env.AI_PROVIDER,
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL,
  };

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
    env.AI_PROVIDER = originalAiConfig.provider;
    env.AI_API_KEY = '';
    env.AI_MODEL = 'gemini-2.5-flash';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    env.AI_PROVIDER = originalAiConfig.provider;
    env.AI_API_KEY = originalAiConfig.apiKey;
    env.AI_MODEL = originalAiConfig.model;
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('enforces RBAC, reports unconfigured AI provider honestly, and triggers emergency safety deterministically', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Grace Patient',
      email: 'grace.ai@example.com',
      phone: '+14155553001',
      role: Role.PATIENT,
    });
    const doctor = await createAndLoginUser({
      fullName: 'Dr. Henry',
      email: 'henry.doc.ai@example.com',
      phone: '+14155553002',
      role: Role.DOCTOR,
    });
    const admin = await createAndLoginUser({
      fullName: 'Admin User',
      email: 'admin.ai@example.com',
      phone: '+14155553003',
      role: Role.ADMIN,
    });

    // Unauthenticated, doctor, and admin blocked from /api/ai/*
    expect((await request(app).get('/api/ai/status')).status).toBe(401);
    expect((await doctor.agent.get('/api/ai/conversations')).status).toBe(403);
    expect((await admin.agent.get('/api/ai/conversations')).status).toBe(403);

    // Unconfigured provider status exposes no secrets and refuses fake AI generation
    const statusRes = await patient.agent.get('/api/ai/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.configured).toBe(false);
    expect(statusRes.body.apiKey).toBeUndefined();

    const unconfiguredChat = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'Explain what blood pressure means.' });
    expect(unconfiguredChat.status).toBe(503);
    expect(unconfiguredChat.body.error.code).toBe('AI_PROVIDER_NOT_CONFIGURED');

    // Emergency symptom triggers deterministic emergency guidance immediately even without AI key
    const emergencyChat = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'I suddenly have severe chest pain and trouble breathing right now.' });
    expect(emergencyChat.status).toBe(200);
    expect(emergencyChat.body.emergencyTriggered).toBe(true);
    expect(emergencyChat.body.assistantMessage.isEmergencyFlag).toBe(true);
    expect(emergencyChat.body.assistantMessage.content).toMatch(/911|emergency/i);

    // Audit log records metadata ONLY — never stores raw patient prompt text
    const auditLogs = await prisma.auditLog.findMany({
      where: { userId: patient.user.id, action: 'AI_EMERGENCY_SAFETY_TRIGGERED' },
    });
    expect(auditLogs).toHaveLength(1);
    expect(JSON.stringify(auditLogs[0].metadata)).not.toContain('chest pain');
  });

  it('calls configured AI provider safely, preserves follow-up context without leaking records, and supports conversation CRUD + IDOR checks', async () => {
    env.AI_PROVIDER = 'gemini';
    env.AI_API_KEY = 'test-backend-secret-key-do-not-expose';
    env.AI_MODEL = 'gemini-2.5-flash';

    const patientA = await createAndLoginUser({
      fullName: 'Olivia Patient',
      email: 'olivia.ai@example.com',
      phone: '+14155553011',
      role: Role.PATIENT,
    });
    const patientB = await createAndLoginUser({
      fullName: 'Liam Patient',
      email: 'liam.ai@example.com',
      phone: '+14155553012',
      role: Role.PATIENT,
    });

    // Seed private record & appointment to prove AI context NEVER auto-loads them
    await prisma.medicalRecord.create({
      data: {
        patientId: patientA.user.id,
        title: 'CONFIDENTIAL_TROPO_RESULT_XYZ',
        category: MedicalRecordCategory.LABORATORY,
        fileType: 'PDF',
      },
    });
    await prisma.appointment.create({
      data: {
        patientId: patientA.user.id,
        doctorName: 'Dr. Secret Specialist',
        specialization: 'Oncology',
        appointmentDate: new Date(Date.now() + 86_400_000),
        timeLabel: '10:00 AM - 10:30 AM',
        mode: 'Video Consultation',
        status: AppointmentStatus.UPCOMING,
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const payloadStr = String(init?.body ?? '');
      // Ensure private medical records, appointments, and profile address are NEVER included in AI prompts
      expect(payloadStr).not.toContain('CONFIDENTIAL_TROPO_RESULT_XYZ');
      expect(payloadStr).not.toContain('Dr. Secret Specialist');
      expect(payloadStr).not.toContain('Secret Home Address 777');

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '### Understanding Blood Pressure\n\nBlood pressure measures the force of blood pushing against your artery walls.',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    // First message creates conversation and derives title
    const msg1 = await patientA.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patientA.csrf)
      .send({ message: 'Explain what blood pressure means.' });
    expect(msg1.status).toBe(200);
    expect(msg1.body.conversation.title).toBe('Explain what blood pressure means.');
    expect(msg1.body.assistantMessage.providerUsed).toBe('gemini');
    const convId = msg1.body.conversation.id as string;

    // Follow-up message passes prior history to provider
    const msg2 = await patientA.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patientA.csrf)
      .send({
        conversationId: convId,
        message: 'What questions should I ask my doctor about it?',
      });
    expect(msg2.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const secondPayload = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body ?? '{}'));
    expect(secondPayload.contents).toHaveLength(3); // prior user + prior assistant + current user
    expect(fetchSpy.mock.calls[1][1]?.headers).toMatchObject({
      'x-goog-api-key': 'test-backend-secret-key-do-not-expose',
    });

    // Conversation list + detail retrieval
    const listRes = await patientA.agent.get('/api/ai/conversations?page=1&limit=10');
    expect(listRes.status).toBe(200);
    expect(listRes.body.conversations).toHaveLength(1);

    const detailRes = await patientA.agent.get(`/api/ai/conversations/${convId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.conversation.messages).toHaveLength(4);

    // Rename conversation
    const renameRes = await patientA.agent
      .put(`/api/ai/conversations/${convId}`)
      .set('X-CSRF-Token', patientA.csrf)
      .send({ title: 'Blood Pressure Study Notes' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.conversation.title).toBe('Blood Pressure Study Notes');

    // IDOR: Patient B cannot view, rename, send message to, or delete Patient A's conversation
    expect((await patientB.agent.get(`/api/ai/conversations/${convId}`)).status).toBe(404);
    expect(
      (
        await patientB.agent
          .put(`/api/ai/conversations/${convId}`)
          .set('X-CSRF-Token', patientB.csrf)
          .send({ title: 'Hijack' })
      ).status
    ).toBe(404);
    expect(
      (
        await patientB.agent
          .post('/api/ai/chat')
          .set('X-CSRF-Token', patientB.csrf)
          .send({ conversationId: convId, message: 'IDOR attempt' })
      ).status
    ).toBe(404);
    expect(
      (
        await patientB.agent
          .delete(`/api/ai/conversations/${convId}`)
          .set('X-CSRF-Token', patientB.csrf)
      ).status
    ).toBe(404);

    // Delete conversation cleanly cascades messages
    const delRes = await patientA.agent
      .delete(`/api/ai/conversations/${convId}`)
      .set('X-CSRF-Token', patientA.csrf);
    expect(delRes.status).toBe(200);
    expect(await prisma.aIMessage.count({ where: { conversationId: convId } })).toBe(0);
  });

  it('handles timeouts, provider errors, invalid input, and per-user AI rate limiting cleanly', async () => {
    env.AI_PROVIDER = 'openai';
    env.AI_API_KEY = 'test-openai-key';
    env.AI_MODEL = 'gpt-4o-mini';

    const patient = await createAndLoginUser({
      fullName: 'Ethan Rate Patient',
      email: 'ethan.ai@example.com',
      phone: '+14155553021',
      role: Role.PATIENT,
    });

    // Input validation: empty or oversized rejected
    const emptyRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: '   ' });
    expect(emptyRes.status).toBe(400);

    const tooLongRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'a'.repeat(2005) });
    expect(tooLongRes.status).toBe(400);

    // Timeout simulation -> 504 AI_PROVIDER_TIMEOUT
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' })
    );
    const timeoutRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'How does sleep affect memory?' });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe('AI_PROVIDER_TIMEOUT');

    // Invalid empty payload -> 502 AI_INVALID_RESPONSE
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [] }), { status: 200 })
    );
    const invalidRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'Explain hydration.' });
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.body.error.code).toBe('AI_INVALID_RESPONSE');

    // User-scoped rate limit (25 per 15 min per user; previous 2 valid-body calls already counted)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Educational summary.' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    let hit429 = false;
    for (let i = 0; i < 26; i++) {
      const r = await patient.agent
        .post('/api/ai/chat')
        .set('X-CSRF-Token', patient.csrf)
        .send({ message: `Question ${i}` });
      if (r.status === 429) {
        hit429 = true;
        expect(r.body.error.code).toBe('AI_RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  it('normalizes Gemini models/ prefix, classifies 400 API_KEY_INVALID & 404 model errors, and answers health education prompts', async () => {
    env.AI_PROVIDER = 'gemini';
    env.AI_API_KEY = 'test-gemini-key';
    env.AI_MODEL = 'models/gemini-2.5-flash';

    const patient = await createAndLoginUser({
      fullName: 'Diag Patient',
      email: 'diag.ai@example.com',
      phone: '+14155553099',
      role: Role.PATIENT,
    });

    // 1. Gemini 400 API_KEY_INVALID -> 503 AI_PROVIDER_AUTH_ERROR
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 400,
            message: 'API key not valid. Please pass a valid API key.',
            status: 'INVALID_ARGUMENT',
          },
        }),
        { status: 400 }
      )
    );

    const badKeyRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'Explain what blood pressure means.' });
    expect(badKeyRes.status).toBe(503);
    expect(badKeyRes.body.error.code).toBe('AI_PROVIDER_AUTH_ERROR');

    // 2. 404 model not found -> 502 AI_MODEL_NOT_FOUND
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: 404, message: 'models/bad-model is not found' } }),
        { status: 404 }
      )
    );
    const badModelRes = await patient.agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', patient.csrf)
      .send({ message: 'Explain what blood pressure means.' });
    expect(badModelRes.status).toBe(502);
    expect(badModelRes.body.error.code).toBe('AI_MODEL_NOT_FOUND');

    // 3. Obsolete gemini-2.5-flash / models/ prefix upgrades to gemini-3.5-flash-lite
    const statusRes = await patient.agent.get('/api/ai/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.model).toBe('gemini-3.5-flash-lite');

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(String(url)).toContain('/models/gemini-3.5-flash-lite:generateContent');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'Educational health explanation for your question.' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const prompts = [
      'Explain what blood pressure means.',
      'What is the difference between viral and bacterial infections?',
      'How does sleep affect the human body?',
      'What questions should I ask my doctor about my test results?',
    ];

    for (const prompt of prompts) {
      const okRes = await patient.agent
        .post('/api/ai/chat')
        .set('X-CSRF-Token', patient.csrf)
        .send({ message: prompt });
      expect(okRes.status).toBe(200);
      expect(okRes.body.assistantMessage.content).toContain('Educational health explanation');
    }

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
