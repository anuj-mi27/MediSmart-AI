import { AccountStatus, ConsultationStatus, DoctorVerificationStatus, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { clearDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'DoctorPortal!2026';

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

async function createAndLoginDoctor(params: {
  fullName: string;
  email: string;
  phone: string;
  regNum: string;
  verificationStatus?: DoctorVerificationStatus;
  verificationNotes?: string;
}) {
  const passwordHash = await hashPassword(STRONG_PW);
  const user = await prisma.user.create({
    data: {
      fullName: params.fullName,
      email: params.email,
      normalizedEmail: params.email.toLowerCase(),
      phone: params.phone,
      normalizedPhone: params.phone,
      passwordHash,
      role: Role.DOCTOR,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
      doctorProfile: {
        create: {
          specialization: 'Cardiology',
          qualification: 'MD, FACC',
          medicalRegistrationNumber: params.regNum,
          experience: 10,
          verificationStatus: params.verificationStatus ?? DoctorVerificationStatus.PENDING,
          verificationNotes: params.verificationNotes ?? null,
        },
      },
    },
  });

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({
    email: params.email,
    password: STRONG_PW,
  });

  return { user, agent, csrfToken: loginRes.body.csrfToken as string };
}

async function createAndLoginUser(role: Role, email: string, phone: string, fullName: string) {
  const passwordHash = await hashPassword(STRONG_PW);
  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      normalizedEmail: email.toLowerCase(),
      phone,
      normalizedPhone: phone,
      passwordHash,
      role,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
    },
  });

  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: STRONG_PW });
  return { user, agent };
}

describe('MediSmart AI Phase 4 — Doctor Dashboard, Profile & Verification Security', () => {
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

  it('serves dashboard, verification status, notifications, and real profile completion to a PENDING doctor while blocking clinical endpoints', async () => {
    const { agent } = await createAndLoginDoctor({
      fullName: 'Dr. Elena Rostova',
      email: 'elena.doc@example.com',
      phone: '+15552001000',
      regNum: 'DOC-PEND-101',
      verificationStatus: DoctorVerificationStatus.PENDING,
    });

    const dash = await agent.get('/api/doctor/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.profile.verificationStatus).toBe('PENDING');
    expect(dash.body.profile.verificationMessage).toBe('Your credentials are awaiting review.');
    expect(dash.body.summary.todayAppointmentsCount).toBe(0);
    expect(dash.body.summary.authorizedPatientCount).toBe(0);
    // Only specialization, qualification, experience are initially set -> 3/8 = 38%
    expect(dash.body.summary.profileCompletionPercentage).toBe(38);
    expect(dash.body.profile.profileCompletion.missingItems).toContain('Professional biography');

    // Clinical endpoints must be blocked for PENDING doctor
    expect((await agent.get('/api/doctor/appointments')).status).toBe(403);
    expect((await agent.get('/api/doctor/availability')).status).toBe(403);
    expect((await agent.get('/api/doctor/patients')).status).toBe(403);
    expect((await agent.get('/api/doctor/consultations')).status).toBe(403);
  });

  it('blocks PATIENT and ADMIN users from all /api/doctor/* endpoints', async () => {
    const patient = await createAndLoginUser(
      Role.PATIENT,
      'pat.guard@example.com',
      '+15552002001',
      'Guard Patient'
    );
    const admin = await createAndLoginUser(
      Role.ADMIN,
      'adm.guard@example.com',
      '+15552002002',
      'Guard Admin'
    );

    expect((await request(app).get('/api/doctor/dashboard')).status).toBe(401);
    expect((await patient.agent.get('/api/doctor/dashboard')).status).toBe(403);
    expect((await patient.agent.get('/api/doctor/profile')).status).toBe(403);
    expect((await patient.agent.get('/api/doctor/patients')).status).toBe(403);
    expect((await admin.agent.get('/api/doctor/dashboard')).status).toBe(403);
    expect((await admin.agent.get('/api/doctor/verification-status')).status).toBe(403);
  });

  it('prevents self-verification, blocks arbitrary credential changes once VERIFIED, and updates profile completion accurately', async () => {
    const { agent, csrfToken } = await createAndLoginDoctor({
      fullName: 'Dr. Marcus Chen',
      email: 'marcus.doc@example.com',
      phone: '+15552003000',
      regNum: 'DOC-VER-201',
      verificationStatus: DoctorVerificationStatus.PENDING,
    });

    // Attempt self-verification or role escalation
    const selfVerify = await agent
      .put('/api/doctor/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        fullName: 'Dr. Marcus Chen',
        verificationStatus: 'VERIFIED',
      });
    expect(selfVerify.status).toBe(400);

    const roleTamper = await agent
      .put('/api/doctor/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        fullName: 'Dr. Marcus Chen',
        role: 'ADMIN',
      });
    expect(roleTamper.status).toBe(400);

    // Legitimate profile update -> 100% completion
    const updateOk = await agent
      .put('/api/doctor/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        profilePhotoUrl: 'https://example.com/marcus.jpg',
        biography:
          'Board-certified internal medicine and cardiology specialist with over 10 years of outpatient clinical experience.',
        clinicName: 'Seattle Heart Clinic',
        clinicAddress: '400 Pine Street, Seattle, WA',
        consultationInfo: '25-minute video and in-person consultations.',
      });
    expect(updateOk.status).toBe(200);
    expect(updateOk.body.profile.profileCompletion.percentage).toBe(100);
    expect(updateOk.body.profile.profileCompletion.missingItems).toEqual([]);

    // Admin verifies doctor in DB -> verified credentials become locked against arbitrary edits
    await prisma.doctorProfile.update({
      where: { medicalRegistrationNumber: 'DOC-VER-201' },
      data: { verificationStatus: DoctorVerificationStatus.VERIFIED },
    });

    const editLockedCred = await agent
      .put('/api/doctor/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        medicalRegistrationNumber: 'TAMPERED-999',
      });
    expect(editLockedCred.status).toBe(403);
    expect(editLockedCred.body.error.code).toBe('CREDENTIAL_CHANGE_REQUIRES_REVIEW');
  });

  it('supports credential resubmission only when REJECTED or NEEDS_ADDITIONAL_INFO', async () => {
    const pendingDoc = await createAndLoginDoctor({
      fullName: 'Dr. Pending',
      email: 'pend.doc@example.com',
      phone: '+15552004001',
      regNum: 'DOC-PEND-401',
      verificationStatus: DoctorVerificationStatus.PENDING,
    });

    const invalidResubmit = await pendingDoc.agent
      .post('/api/doctor/verification-status/resubmit')
      .set('X-CSRF-Token', pendingDoc.csrfToken)
      .send({
        specialization: 'Cardiology',
        qualification: 'MD',
        medicalRegistrationNumber: 'DOC-PEND-401',
        experience: 10,
        additionalDetails: 'Trying to resubmit while already pending.',
      });
    expect(invalidResubmit.status).toBe(400);

    const needsInfoDoc = await createAndLoginDoctor({
      fullName: 'Dr. Needs Info',
      email: 'needs.info@example.com',
      phone: '+15552004002',
      regNum: 'DOC-INFO-402',
      verificationStatus: DoctorVerificationStatus.NEEDS_ADDITIONAL_INFO,
      verificationNotes: 'Please clarify board certification year.',
    });

    const verBefore = await needsInfoDoc.agent.get('/api/doctor/verification-status');
    expect(verBefore.status).toBe(200);
    expect(verBefore.body.verification.canResubmit).toBe(true);
    expect(verBefore.body.verification.verificationNotes).toBe(
      'Please clarify board certification year.'
    );

    const resubmitOk = await needsInfoDoc.agent
      .post('/api/doctor/verification-status/resubmit')
      .set('X-CSRF-Token', needsInfoDoc.csrfToken)
      .send({
        specialization: 'Cardiology',
        qualification: 'MD, FACC (2018)',
        medicalRegistrationNumber: 'DOC-INFO-402',
        experience: 11,
        clinicName: 'Boston Medical Hub',
        additionalDetails: 'Updated qualification with board certification year 2018.',
      });
    expect(resubmitOk.status).toBe(200);
    expect(resubmitOk.body.verification.verificationStatus).toBe('PENDING');
    expect(resubmitOk.body.verification.resubmittedAt).toBeTruthy();
  });

  it('restricts authorized patients, appointments, and consultations strictly to the authenticated verified doctor', async () => {
    const docA = await createAndLoginDoctor({
      fullName: 'Dr. Alpha',
      email: 'alpha.doc@example.com',
      phone: '+15552005001',
      regNum: 'DOC-ALPHA-501',
      verificationStatus: DoctorVerificationStatus.VERIFIED,
    });
    const docB = await createAndLoginDoctor({
      fullName: 'Dr. Beta',
      email: 'beta.doc@example.com',
      phone: '+15552005002',
      regNum: 'DOC-BETA-502',
      verificationStatus: DoctorVerificationStatus.VERIFIED,
    });

    const pat1 = await createAndLoginUser(
      Role.PATIENT,
      'pat1.rel@example.com',
      '+15552005101',
      'Authorized Patient One'
    );
    const pat2 = await createAndLoginUser(
      Role.PATIENT,
      'pat2.rel@example.com',
      '+15552005102',
      'Other Doctor Patient Two'
    );

    // Patient 1 has appointment + consultation with Doctor Alpha; Patient 2 only with Doctor Beta
    await prisma.appointment.create({
      data: {
        patientId: pat1.user.id,
        doctorId: docA.user.id,
        doctorName: 'Dr. Alpha',
        specialization: 'Cardiology',
        appointmentDate: new Date(),
        timeLabel: '10:00 AM',
        mode: 'Video',
      },
    });
    await prisma.appointment.create({
      data: {
        patientId: pat2.user.id,
        doctorId: docB.user.id,
        doctorName: 'Dr. Beta',
        specialization: 'Cardiology',
        appointmentDate: new Date(),
        timeLabel: '11:00 AM',
        mode: 'In-Person',
      },
    });
    await prisma.consultationNote.create({
      data: {
        doctorId: docA.user.id,
        patientId: pat1.user.id,
        subjectiveNotes: 'Routine follow-up',
        status: ConsultationStatus.COMPLETED,
      },
    });
    await prisma.consultationNote.create({
      data: {
        doctorId: docB.user.id,
        patientId: pat2.user.id,
        subjectiveNotes: 'Confidential note for Doctor Beta',
        status: ConsultationStatus.COMPLETED,
      },
    });

    const patientsA = await docA.agent.get('/api/doctor/patients');
    expect(patientsA.status).toBe(200);
    expect(patientsA.body.patients).toHaveLength(1);
    expect(patientsA.body.patients[0].fullName).toBe('Authorized Patient One');

    const consultsA = await docA.agent.get('/api/doctor/consultations');
    expect(consultsA.status).toBe(200);
    expect(consultsA.body.consultations).toHaveLength(1);
    expect(consultsA.body.consultations[0].patientName).toBe('Authorized Patient One');

    const apptsA = await docA.agent.get('/api/doctor/appointments');
    expect(apptsA.status).toBe(200);
    expect(apptsA.body.appointments).toHaveLength(1);
    expect(apptsA.body.appointments[0].patientName).toBe('Authorized Patient One');
  });

  it('supports notifications, settings, password change, and deletion request for doctors', async () => {
    const doc = await createAndLoginDoctor({
      fullName: 'Dr. Settings',
      email: 'settings.doc@example.com',
      phone: '+15552006001',
      regNum: 'DOC-SET-601',
    });

    const notifs = await doc.agent.get('/api/doctor/notifications');
    expect(notifs.status).toBe(200);
    expect(notifs.body.notifications.length).toBeGreaterThanOrEqual(1);

    const markAll = await doc.agent
      .put('/api/doctor/notifications')
      .set('X-CSRF-Token', doc.csrfToken)
      .send({ markAll: true });
    expect(markAll.status).toBe(200);

    const settingsGet = await doc.agent.get('/api/doctor/settings');
    expect(settingsGet.status).toBe(200);
    expect(settingsGet.body.settings.sessions.length).toBeGreaterThanOrEqual(1);

    const settingsPut = await doc.agent
      .put('/api/doctor/settings')
      .set('X-CSRF-Token', doc.csrfToken)
      .send({ emailNotificationsEnabled: false });
    expect(settingsPut.status).toBe(200);

    const newPw = 'UpdatedDoctor!2026';
    const pwRes = await doc.agent
      .post('/api/doctor/change-password')
      .set('X-CSRF-Token', doc.csrfToken)
      .send({
        currentPassword: STRONG_PW,
        newPassword: newPw,
        confirmPassword: newPw,
      });
    expect(pwRes.status).toBe(200);

    const delRes = await doc.agent
      .post('/api/doctor/account-deletion-request')
      .set('X-CSRF-Token', pwRes.body.csrfToken)
      .send({ currentPassword: newPw, reason: 'Phase 4 test' });
    expect(delRes.status).toBe(200);
    expect(delRes.body.deletionRequestedAt).toBeTruthy();
  });
});
