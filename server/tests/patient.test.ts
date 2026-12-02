import { AccountStatus, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { clearDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'PatientDash!2026';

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
    },
  });

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({
    email: params.email,
    password: STRONG_PW,
  });

  return { user, agent, csrfToken: loginRes.body.csrfToken as string };
}

describe('MediSmart AI Phase 3 — Patient Dashboard APIs & Ownership Security', () => {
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

  it('serves dashboard, appointments, records, and notifications strictly to verified PATIENT', async () => {
    const { agent } = await createAndLoginUser({
      fullName: 'Maya Lin',
      email: 'maya@example.com',
      phone: '+15551002000',
      role: Role.PATIENT,
    });

    const dash = await agent.get('/api/patient/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.profile.fullName).toBe('Maya Lin');
    expect(dash.body.summary.upcomingAppointmentsCount).toBe(0);
    expect(dash.body.summary.medicalRecordsCount).toBe(0);
    expect(dash.body.summary.activeRemindersCount).toBe(0);
    expect(dash.body.upcomingAppointments).toEqual([]);
    expect(dash.body.recentRecords).toEqual([]);
    expect(dash.body.notifications.length).toBeGreaterThanOrEqual(1);

    const apts = await agent.get('/api/patient/appointments');
    expect(apts.status).toBe(200);
    expect(apts.body.appointments).toEqual([]);

    const recs = await agent.get('/api/patient/records');
    expect(recs.status).toBe(200);
    expect(recs.body.records).toEqual([]);
  });

  it('blocks unauthenticated, unverified, DOCTOR, and ADMIN access to /api/patient/*', async () => {
    // Unauthenticated
    expect((await request(app).get('/api/patient/dashboard')).status).toBe(401);

    // Unverified patient
    const unverified = await createAndLoginUser({
      fullName: 'Unverified Patient',
      email: 'unverified.p@example.com',
      phone: '+15551002001',
      role: Role.PATIENT,
      verified: false,
    });
    expect((await unverified.agent.get('/api/patient/dashboard')).status).toBe(403);

    // Doctor blocked
    const doctor = await createAndLoginUser({
      fullName: 'Dr. Jordan',
      email: 'doc.p@example.com',
      phone: '+15551002002',
      role: Role.DOCTOR,
    });
    expect((await doctor.agent.get('/api/patient/dashboard')).status).toBe(403);
    expect((await doctor.agent.get('/api/patient/profile')).status).toBe(403);
    expect((await doctor.agent.get('/api/patient/records')).status).toBe(403);

    // Admin blocked
    const admin = await createAndLoginUser({
      fullName: 'Admin User',
      email: 'admin.p@example.com',
      phone: '+15551002003',
      role: Role.ADMIN,
    });
    expect((await admin.agent.get('/api/patient/dashboard')).status).toBe(403);
    expect((await admin.agent.get('/api/patient/reminders')).status).toBe(403);
  });

  it('allows updating patient profile fields while blocking role or verification tampering', async () => {
    const { agent, csrfToken } = await createAndLoginUser({
      fullName: 'Samira Patel',
      email: 'samira@example.com',
      phone: '+15551003000',
      role: Role.PATIENT,
    });

    // Reject unknown/protected fields like role via strict schema
    const tamperRes = await agent
      .put('/api/patient/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        fullName: 'Samira Patel',
        role: 'ADMIN',
      });
    expect(tamperRes.status).toBe(400);

    // Legitimate profile update
    const updateRes = await agent
      .put('/api/patient/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        fullName: 'Samira K. Patel',
        dateOfBirth: '1992-05-14',
        gender: 'Female',
        address: '120 Care Ave, Boston, MA',
        emergencyContactName: 'Rohan Patel',
        emergencyContactPhone: '+1 555 222 8899',
        emailNotificationsEnabled: false,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.profile.fullName).toBe('Samira K. Patel');
    expect(updateRes.body.profile.dateOfBirth).toBe('1992-05-14');
    expect(updateRes.body.profile.profileCompletion.percentage).toBe(100);
    expect(updateRes.body.profile.emailNotificationsEnabled).toBe(false);
    expect(updateRes.body.profile.role).toBe('PATIENT');
  });

  it('enforces strict patient ownership on reminders and notifications (no IDOR)', async () => {
    const patientA = await createAndLoginUser({
      fullName: 'Patient A',
      email: 'patient.a@example.com',
      phone: '+15551004001',
      role: Role.PATIENT,
    });
    const patientB = await createAndLoginUser({
      fullName: 'Patient B',
      email: 'patient.b@example.com',
      phone: '+15551004002',
      role: Role.PATIENT,
    });

    // Patient A creates a reminder
    const createRes = await patientA.agent
      .post('/api/patient/reminders')
      .set('X-CSRF-Token', patientA.csrfToken)
      .send({
        title: 'Morning blood pressure check',
        notes: 'Before breakfast',
        scheduledDate: '2026-12-01',
        scheduledTime: '08:00',
      });
    expect(createRes.status).toBe(201);
    const reminderId = createRes.body.reminder.id as string;

    // Patient B cannot see, edit, or delete Patient A's reminder
    const listB = await patientB.agent.get('/api/patient/reminders');
    expect(listB.body.reminders).toHaveLength(0);

    const patchB = await patientB.agent
      .patch(`/api/patient/reminders/${reminderId}`)
      .set('X-CSRF-Token', patientB.csrfToken)
      .send({ title: 'Tampered' });
    expect(patchB.status).toBe(404);

    const deleteB = await patientB.agent
      .delete(`/api/patient/reminders/${reminderId}`)
      .set('X-CSRF-Token', patientB.csrfToken);
    expect(deleteB.status).toBe(404);

    // Patient A can update and mark notifications read
    const patchA = await patientA.agent
      .patch(`/api/patient/reminders/${reminderId}`)
      .set('X-CSRF-Token', patientA.csrfToken)
      .send({ status: 'COMPLETED' });
    expect(patchA.status).toBe(200);
    expect(patchA.body.reminder.status).toBe('COMPLETED');

    const notifsA = await patientA.agent.get('/api/patient/notifications');
    const notifId = notifsA.body.notifications[0].id as string;

    // Patient B cannot mark Patient A's notification read
    const readByB = await patientB.agent
      .patch(`/api/patient/notifications/${notifId}/read`)
      .set('X-CSRF-Token', patientB.csrfToken);
    expect(readByB.status).toBe(404);

    // Patient A marks read
    const readByA = await patientA.agent
      .patch(`/api/patient/notifications/${notifId}/read`)
      .set('X-CSRF-Token', patientA.csrfToken);
    expect(readByA.status).toBe(200);
  });

  it('supports password change, session management, and secure deletion request logging', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Liam Chen',
      email: 'liam@example.com',
      phone: '+15551005000',
      role: Role.PATIENT,
    });

    const sessionsRes = await patient.agent.get('/api/patient/sessions');
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.sessions.length).toBeGreaterThanOrEqual(1);
    expect(sessionsRes.body.sessions[0].isCurrent).toBe(true);

    const nextPw = 'UpdatedPatient!2026';
    const pwRes = await patient.agent
      .post('/api/patient/change-password')
      .set('X-CSRF-Token', patient.csrfToken)
      .send({
        currentPassword: STRONG_PW,
        newPassword: nextPw,
        confirmPassword: nextPw,
      });
    expect(pwRes.status).toBe(200);
    const rotatedCsrf = pwRes.body.csrfToken as string;

    const delRes = await patient.agent
      .post('/api/patient/account-deletion-request')
      .set('X-CSRF-Token', rotatedCsrf)
      .send({
        currentPassword: nextPw,
        reason: 'Testing compliance deletion workflow',
      });
    expect(delRes.status).toBe(200);
    expect(delRes.body.deletionRequestedAt).toBeTruthy();
  });
});
