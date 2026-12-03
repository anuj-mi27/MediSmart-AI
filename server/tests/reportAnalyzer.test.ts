import { AccountStatus, DoctorVerificationStatus, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { setAIProviderOverrideForTests } = await import('../src/services/aiProviderService.js');
const { redactPersonalIdentifiers } = await import('../src/services/reportAnalyzerService.js');
const { clearTestPrivateStorage } = await import('../src/services/storageService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'MediSmart!2026';

// Minimal valid 1x1 PNG buffer (magic bytes + IHDR + IEND)
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

async function resetDatabase() {
  await clearTestPrivateStorage();
  await prisma.reportAccessPermission.deleteMany();
  await prisma.reportAnalysis.deleteMany();
  await prisma.medicalReportResult.deleteMany();
  await prisma.medicalReport.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.patientProfile.deleteMany();
  await prisma.doctorProfile.deleteMany();
  await prisma.user.deleteMany();
}

async function createAndLoginPatient(email: string, phone: string, fullName: string) {
  const pwHash = await hashPassword(STRONG_PW);
  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      normalizedEmail: email.toLowerCase(),
      phone,
      normalizedPhone: phone,
      passwordHash: pwHash,
      role: Role.PATIENT,
      emailVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
    },
  });
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email, password: STRONG_PW });
  return { user, agent, csrfToken: login.body.csrfToken as string };
}

async function createAndLoginDoctor(
  email: string,
  phone: string,
  regNum: string,
  verificationStatus: DoctorVerificationStatus
) {
  const pwHash = await hashPassword(STRONG_PW);
  const user = await prisma.user.create({
    data: {
      fullName: 'Dr. Ananya Sen',
      email,
      normalizedEmail: email.toLowerCase(),
      phone,
      normalizedPhone: phone,
      passwordHash: pwHash,
      role: Role.DOCTOR,
      emailVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
      doctorProfile: {
        create: {
          doctorCode: `DR-2026-${regNum.slice(-6).toUpperCase()}`,
          specialization: 'Internal Medicine',
          qualification: 'MD',
          medicalRegistrationNumber: regNum,
          experience: 8,
          verificationStatus,
        },
      },
    },
  });
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email, password: STRONG_PW });
  return { user, agent, csrfToken: login.body.csrfToken as string };
}

describe('MediSmart AI Phase 9 — AI Medical Report Analyzer', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    setAIProviderOverrideForTests(null);
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('redacts personal identifiers before sending report text to AI providers', () => {
    const raw = 'Patient Name: John Doe\nEmail: john.doe@example.com\nPhone: +91 9876543210\nHemoglobin: 11.2 g/dL (12.0 - 15.5)';
    const redacted = redactPersonalIdentifiers(raw);
    expect(redacted).not.toContain('John Doe');
    expect(redacted).not.toContain('john.doe@example.com');
    expect(redacted).not.toContain('9876543210');
    expect(redacted).toContain('Hemoglobin: 11.2 g/dL (12.0 - 15.5)');
  });

  it('validates upload magic bytes and rejects disguised HTML files', async () => {
    const patientA = await createAndLoginPatient('pat.a@example.com', '+919800000001', 'Patient A');

    const badUpload = await patientA.agent
      .post('/api/reports/upload')
      .set('X-CSRF-Token', patientA.csrfToken)
      .field('title', 'Malicious File')
      .field('reportType', 'CBC')
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(badUpload.status).toBe(400);
    expect(badUpload.body.error.code).toBe('INVALID_FILE_CONTENT');
  });

  it('validates AI JSON responses, falls back to manual confirmation on malformed AI output, and supports confirmation', async () => {
    const patientA = await createAndLoginPatient('pat.ai@example.com', '+919800000002', 'Patient AI');

    // 1. Valid mocked AI response
    setAIProviderOverrideForTests(async () => ({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      content: JSON.stringify({
        confidence: 'HIGH',
        overallSummaryEnglish: 'Hemoglobin is slightly below the printed lab range.',
        overallSummaryHindi: 'हीमोग्लोबिन लैब की सामान्य सीमा से थोड़ा कम है।',
        questionsForDoctor: ['Should I check iron levels?'],
        results: [
          {
            testName: 'Hemoglobin',
            measuredValue: '11.2',
            numericValue: 11.2,
            unit: 'g/dL',
            referenceRange: '12.0 - 15.5',
            refMin: 12.0,
            refMax: 15.5,
            status: 'LOW',
            whatItMeasures: 'Oxygen-carrying protein in red blood cells.',
            englishExplanation: 'Slightly below the lab reference range.',
            hindiExplanation: 'लैब की सामान्य सीमा से थोड़ा कम है।',
            doctorQuestions: ['Should I check iron levels?'],
          },
        ],
      }),
    }));

    const okUpload = await patientA.agent
      .post('/api/reports/upload')
      .set('X-CSRF-Token', patientA.csrfToken)
      .field('title', 'CBC Report')
      .field('reportType', 'CBC')
      .attach('file', VALID_PNG_BUFFER, { filename: 'cbc.png', contentType: 'image/png' });

    expect(okUpload.status).toBe(201);
    expect(okUpload.body.report.processingStatus).toBe('COMPLETED');
    expect(okUpload.body.report.results[0].status).toBe('LOW');
    expect(okUpload.body.report.analysis.overallSummaryHindi).toContain('हीमोग्लोबिन');

    // 2. Malformed AI JSON must trigger NEEDS_CONFIRMATION instead of inventing values
    setAIProviderOverrideForTests(async () => ({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      content: 'NOT_VALID_JSON_AT_ALL',
    }));

    const fallbackUpload = await patientA.agent
      .post('/api/reports/upload')
      .set('X-CSRF-Token', patientA.csrfToken)
      .field('title', 'Blurry Scan')
      .field('reportType', 'THYROID_PROFILE')
      .attach('file', VALID_PNG_BUFFER, { filename: 'scan.png', contentType: 'image/png' });

    expect(fallbackUpload.status).toBe(201);
    expect(fallbackUpload.body.report.processingStatus).toBe('NEEDS_CONFIRMATION');
    expect(fallbackUpload.body.report.needsManualConfirmation).toBe(true);

    // 3. Manual confirmation updates status to COMPLETED
    setAIProviderOverrideForTests(null);
    const confirmRes = await patientA.agent
      .patch(`/api/reports/${fallbackUpload.body.report.id}/confirm`)
      .set('X-CSRF-Token', patientA.csrfToken)
      .send({
        results: [
          { testName: 'TSH', measuredValue: '6.4', unit: 'mIU/L', referenceRange: '0.4 - 4.0' },
        ],
      });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.report.processingStatus).toBe('COMPLETED');
    expect(confirmRes.body.report.results[0].status).toBe('HIGH');
  });

  it('enforces patient ownership and explicit doctor permission checks', async () => {
    const patientA = await createAndLoginPatient('own.a@example.com', '+919800000010', 'Owner A');
    const patientB = await createAndLoginPatient('own.b@example.com', '+919800000011', 'Other B');
    const verifiedDoc = await createAndLoginDoctor(
      'doc.ver@example.com',
      '+919800000012',
      'MCI100001',
      DoctorVerificationStatus.VERIFIED
    );
    const pendingDoc = await createAndLoginDoctor(
      'doc.pend@example.com',
      '+919800000013',
      'MCI100002',
      DoctorVerificationStatus.PENDING
    );

    const upload = await patientA.agent
      .post('/api/reports/upload')
      .set('X-CSRF-Token', patientA.csrfToken)
      .field('title', 'Lipid Report')
      .field('reportType', 'LIPID_PROFILE')
      .attach('file', VALID_PNG_BUFFER, { filename: 'lipid.png', contentType: 'image/png' });
    const reportId = upload.body.report.id as string;

    // Patient B cannot view or download Patient A's report
    expect((await patientB.agent.get(`/api/reports/${reportId}`)).status).toBe(403);
    expect((await patientB.agent.get(`/api/reports/${reportId}/download`)).status).toBe(403);

    // Unverified doctor blocked from /api/doctor/reports
    expect((await pendingDoc.agent.get('/api/doctor/reports')).status).toBe(403);

    // Verified doctor cannot view Patient A's report without explicit permission
    expect((await verifiedDoc.agent.get(`/api/doctor/reports/${reportId}`)).status).toBe(403);

    // Patient A grants permission to verified doctor
    const grant = await patientA.agent
      .post(`/api/reports/${reportId}/permissions`)
      .set('X-CSRF-Token', patientA.csrfToken)
      .send({ doctorId: verifiedDoc.user.id });
    expect(grant.status).toBe(200);

    // Verified doctor can now view & download
    expect((await verifiedDoc.agent.get(`/api/doctor/reports/${reportId}`)).status).toBe(200);
    expect((await verifiedDoc.agent.get(`/api/doctor/reports/${reportId}/download`)).status).toBe(200);

    // Patient A revokes permission -> verified doctor loses access immediately
    const revoke = await patientA.agent
      .delete(`/api/reports/${reportId}/permissions/${verifiedDoc.user.id}`)
      .set('X-CSRF-Token', patientA.csrfToken);
    expect(revoke.status).toBe(200);
    expect((await verifiedDoc.agent.get(`/api/doctor/reports/${reportId}`)).status).toBe(403);
  });
});
