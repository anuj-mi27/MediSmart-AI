import { AccountStatus, DoctorVerificationStatus, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { clearDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'AdminPortal!2026';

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

async function createAndLogin(params: {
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
    },
  });

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({
    email: params.email,
    password: STRONG_PW,
  });

  return { user, agent, csrfToken: loginRes.body.csrfToken as string };
}

describe('MediSmart AI Phase 5 — Admin Dashboard, Doctor Verification & Governance', () => {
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

  it('blocks unauthenticated, PATIENT, DOCTOR, and unverified ADMIN access to /api/admin/*', async () => {
    const patient = await createAndLogin({
      fullName: 'Patient Guard',
      email: 'pat.adm@example.com',
      phone: '+15553001001',
      role: Role.PATIENT,
    });
    const doctor = await createAndLogin({
      fullName: 'Doctor Guard',
      email: 'doc.adm@example.com',
      phone: '+15553001002',
      role: Role.DOCTOR,
    });
    await prisma.doctorProfile.create({
      data: {
        userId: doctor.user.id,
        specialization: 'Cardiology',
        qualification: 'MD',
        medicalRegistrationNumber: 'GUARD-DOC-1',
        experience: 8,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });
    const unverifiedAdmin = await createAndLogin({
      fullName: 'Unverified Admin',
      email: 'unver.adm@example.com',
      phone: '+15553001003',
      role: Role.ADMIN,
      verified: false,
    });

    expect((await request(app).get('/api/admin/dashboard')).status).toBe(401);
    expect((await patient.agent.get('/api/admin/dashboard')).status).toBe(403);
    expect((await patient.agent.get('/api/admin/users')).status).toBe(403);
    expect((await doctor.agent.get('/api/admin/dashboard')).status).toBe(403);
    expect((await doctor.agent.get('/api/admin/doctors')).status).toBe(403);
    expect((await unverifiedAdmin.agent.get('/api/admin/dashboard')).status).toBe(403);
  });

  it('serves real dashboard statistics, user filtering, and secure suspension/reactivation with session revocation', async () => {
    const admin = await createAndLogin({
      fullName: 'Platform Admin',
      email: 'admin.main@example.com',
      phone: '+15553002000',
      role: Role.ADMIN,
    });

    const patient = await createAndLogin({
      fullName: 'Jordan Patient',
      email: 'jordan.pat@example.com',
      phone: '+15553002001',
      role: Role.PATIENT,
    });

    // Dashboard stats match real DB records
    const dash = await admin.agent.get('/api/admin/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.stats.totalUsers).toBe(2);
    expect(dash.body.stats.totalPatients).toBe(1);
    expect(dash.body.stats.totalDoctors).toBe(0);

    // Search & Filter users
    const usersRes = await admin.agent.get('/api/admin/users?q=Jordan&filter=PATIENT');
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users).toHaveLength(1);
    expect(usersRes.body.users[0].email).toBe('jordan.pat@example.com');

    // Admin cannot suspend themselves
    const selfSuspend = await admin.agent
      .put(`/api/admin/users/${admin.user.id}/status`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ accountStatus: 'SUSPENDED', reason: 'Self test' });
    expect(selfSuspend.status).toBe(403);

    // Suspension requires reason >= 5 chars
    const missingReason = await admin.agent
      .put(`/api/admin/users/${patient.user.id}/status`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ accountStatus: 'SUSPENDED', reason: 'no' });
    expect(missingReason.status).toBe(400);

    // Suspend patient -> revokes patient's active session & logs audit
    const suspendOk = await admin.agent
      .put(`/api/admin/users/${patient.user.id}/status`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ accountStatus: 'SUSPENDED', reason: 'Compliance verification hold' });
    expect(suspendOk.status).toBe(200);
    expect(suspendOk.body.user.accountStatus).toBe('SUSPENDED');

    // Patient's previously active session is invalidated
    expect((await patient.agent.get('/api/patient/dashboard')).status).toBe(401);

    // Reactivate patient
    const reactivateOk = await admin.agent
      .put(`/api/admin/users/${patient.user.id}/status`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ accountStatus: 'ACTIVE' });
    expect(reactivateOk.status).toBe(200);
    expect(reactivateOk.body.user.accountStatus).toBe('ACTIVE');
  });

  it('executes full doctor verification lifecycle: registration -> request info -> resubmit -> reject -> verify + document security', async () => {
    const admin = await createAndLogin({
      fullName: 'Chief Verifier',
      email: 'verifier.admin@example.com',
      phone: '+15553003000',
      role: Role.ADMIN,
    });

    // Register a new doctor via public auth API
    const docAgent = request.agent(app);
    const regDoc = await docAgent.post('/api/auth/register/doctor').send({
      fullName: 'Dr. Kavita Rao',
      email: 'kavita.rao@clinic.example',
      phone: '+15553003001',
      password: STRONG_PW,
      confirmPassword: STRONG_PW,
      specialization: 'Neurology',
      qualification: 'MD, DM',
      medicalRegistrationNumber: 'MED-ADM-7788',
      experience: 9,
      clinicName: 'Metro Neuro Care',
      acceptTerms: true,
    });
    expect(regDoc.status).toBe(201);
    const docId = regDoc.body.user.id as string;

    // Complete doctor's email/phone verification so doctor can access /api/doctor/*
    await prisma.user.update({
      where: { id: docId },
      data: {
        emailVerified: true,
        phoneVerified: true,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    const docLogin = await docAgent.post('/api/auth/login').send({
      email: 'kavita.rao@clinic.example',
      password: STRONG_PW,
    });
    const docCsrf = docLogin.body.csrfToken as string;

    // Admin sees notification for new doctor registration
    const adminNotifs = await admin.agent.get('/api/admin/notifications');
    expect(adminNotifs.status).toBe(200);
    expect(adminNotifs.body.notifications.length).toBeGreaterThanOrEqual(1);

    // Admin views doctor in pending verification queue & sees accurate emailVerified/phoneVerified
    const pendingQueue = await admin.agent.get('/api/admin/doctors/pending-verification');
    expect(pendingQueue.status).toBe(200);
    expect(pendingQueue.body.doctors[0].emailVerified).toBe(true);
    expect(pendingQueue.body.doctors[0].phoneVerified).toBe(true);

    // Admin views doctor details & protected verification document
    const detail = await admin.agent.get(`/api/admin/doctors/${docId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.doctor.documents.length).toBe(1);
    const docRecordId = detail.body.doctor.documents[0].id as string;

    const docAccess = await admin.agent.get(
      `/api/admin/doctors/${docId}/documents/${docRecordId}`
    );
    expect(docAccess.status).toBe(200);
    expect(docAccess.body.document.referenceCode).toBe('MED-ADM-7788');

    // Non-admin cannot access verification document endpoint
    expect(
      (await docAgent.get(`/api/admin/doctors/${docId}/documents/${docRecordId}`)).status
    ).toBe(403);

    // 1) Request additional info
    const infoRes = await admin.agent
      .put(`/api/admin/doctors/${docId}/request-information`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ reason: 'Please provide board fellowship year.' });
    expect(infoRes.status).toBe(200);
    expect(infoRes.body.doctor.verificationStatus).toBe('NEEDS_ADDITIONAL_INFO');

    // Doctor resubmits updated info -> returns to PENDING
    const resubmit = await docAgent
      .post('/api/doctor/verification-status/resubmit')
      .set('X-CSRF-Token', docCsrf)
      .send({
        specialization: 'Neurology',
        qualification: 'MD, DM (2019)',
        medicalRegistrationNumber: 'MED-ADM-7788',
        experience: 9,
        clinicName: 'Metro Neuro Care',
        additionalDetails: 'Added neurology board fellowship completion year 2019.',
      });
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.verification.verificationStatus).toBe('PENDING');

    // 2) Reject requires reason -> sets REJECTED
    const rejectRes = await admin.agent
      .put(`/api/admin/doctors/${docId}/reject`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ reason: 'Registry mismatch detected during initial check.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.doctor.verificationStatus).toBe('REJECTED');

    // Clinical doctor endpoints remain blocked while rejected
    expect((await docAgent.get('/api/doctor/patients')).status).toBe(403);

    // 3) Admin approves & verifies doctor
    const verifyRes = await admin.agent
      .put(`/api/admin/doctors/${docId}/verify`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ notes: 'License confirmed.' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.doctor.verificationStatus).toBe('VERIFIED');
    expect(verifyRes.body.doctor.verifiedAt).toBeTruthy();
    expect(verifyRes.body.doctor.reviewedByAdminName).toBe('Chief Verifier');

    // Doctor now gains access to verified clinician endpoints
    expect((await docAgent.get('/api/doctor/patients')).status).toBe(200);
  });

  it('serves analytics, appointments metadata, sanitized audit logs, notifications, and admin settings', async () => {
    const admin = await createAndLogin({
      fullName: 'Ops Admin',
      email: 'ops.admin@example.com',
      phone: '+15553004000',
      role: Role.ADMIN,
    });

    const analytics = await admin.agent.get('/api/admin/analytics');
    expect(analytics.status).toBe(200);
    expect(analytics.body.analytics.totals.totalUsers).toBe(1);
    expect(analytics.body.analytics.userRoleDistribution).toHaveLength(2);

    const appts = await admin.agent.get('/api/admin/appointments');
    expect(appts.status).toBe(200);
    expect(appts.body.appointments).toEqual([]);

    const logs = await admin.agent.get('/api/admin/audit-logs?eventType=AUTH');
    expect(logs.status).toBe(200);
    expect(logs.body.logs.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(logs.body.logs)).not.toContain('passwordHash');

    // Settings update & password change
    const settingsGet = await admin.agent.get('/api/admin/settings');
    expect(settingsGet.status).toBe(200);
    expect(settingsGet.body.settings.account.role).toBe('ADMIN');

    const settingsPut = await admin.agent
      .put('/api/admin/settings')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        fullName: 'Ops Lead Admin',
        department: 'Clinical Governance',
        compactTables: true,
      });
    expect(settingsPut.status).toBe(200);
    expect(settingsPut.body.settings.account.fullName).toBe('Ops Lead Admin');
    expect(settingsPut.body.settings.preferences.compactTables).toBe(true);

    // Reject arbitrary role tampering on admin settings
    const tamperRole = await admin.agent
      .put('/api/admin/settings')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ role: 'PATIENT' });
    expect(tamperRole.status).toBe(400);

    const newPw = 'UpdatedAdmin!2026';
    const pwRes = await admin.agent
      .post('/api/admin/change-password')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        currentPassword: STRONG_PW,
        newPassword: newPw,
        confirmPassword: newPw,
      });
    expect(pwRes.status).toBe(200);
  });
});
