import {
  AccountStatus,
  AppointmentStatus,
  DoctorVerificationStatus,
  NotificationType,
  Role,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const {
  createPatientNotification,
  dispatchDueAppointmentReminders,
  dispatchDueMedicationReminders,
} = await import('../src/services/notificationService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'MediSmart!2026';

async function resetDatabase() {
  await prisma.appointmentReminderLog.deleteMany();
  await prisma.reminderHistoryLog.deleteMany();
  await prisma.patientReminder.deleteMany();
  await prisma.patientNotification.deleteMany();
  await prisma.doctorNotification.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.appointment.deleteMany();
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

async function createAndLoginDoctor(email: string, phone: string, regNum: string) {
  const pwHash = await hashPassword(STRONG_PW);
  const user = await prisma.user.create({
    data: {
      fullName: 'Dr. Kavita Rao',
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
          specialization: 'Internal Medicine',
          qualification: 'MD',
          medicalRegistrationNumber: regNum,
          experience: 8,
          verificationStatus: DoctorVerificationStatus.VERIFIED,
          timezone: 'Asia/Kolkata',
        },
      },
    },
  });
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email, password: STRONG_PW });
  return { user, agent, csrfToken: login.body.csrfToken as string };
}

describe('Phase 10: Smart Notification & Reminder System', () => {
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

  it('supports patient & doctor notification CRUD, mark read/all, delete, and IDOR protection', async () => {
    const p1 = await createAndLoginPatient('p1@example.com', '+15550001001', 'Patient One');
    const p2 = await createAndLoginPatient('p2@example.com', '+15550001002', 'Patient Two');
    const doc = await createAndLoginDoctor('doc1@example.com', '+15550002001', 'REG-1001');

    const p1Notif = await prisma.patientNotification.create({
      data: {
        userId: p1.user.id,
        type: NotificationType.REPORT,
        title: 'Lab Analysis Ready',
        message: 'Your CBC analysis is ready.',
        actionUrl: '/patient/report-explainer',
      },
    });

    const p2DeleteAttempt = await p2.agent
      .delete(`/api/patient/notifications/${p1Notif.id}`)
      .set('x-csrf-token', p2.csrfToken);
    expect(p2DeleteAttempt.status).toBe(404);

    const p1MarkRead = await p1.agent
      .patch(`/api/patient/notifications/${p1Notif.id}/read`)
      .set('x-csrf-token', p1.csrfToken);
    expect(p1MarkRead.status).toBe(200);

    const p1Delete = await p1.agent
      .delete(`/api/patient/notifications/${p1Notif.id}`)
      .set('x-csrf-token', p1.csrfToken);
    expect(p1Delete.status).toBe(200);

    const docNotif = await prisma.doctorNotification.create({
      data: {
        userId: doc.user.id,
        type: NotificationType.REPORT,
        title: 'Shared Report',
        message: 'Patient shared a report.',
      },
    });

    const docDelete = await doc.agent
      .delete(`/api/doctor/notifications/${docNotif.id}`)
      .set('x-csrf-token', doc.csrfToken);
    expect(docDelete.status).toBe(200);
  });

  it('creates smart medication reminders, logs adherence history, and deduplicates scheduled alerts', async () => {
    const p1 = await createAndLoginPatient('medp@example.com', '+15550001003', 'Med Patient');

    const createRes = await p1.agent
      .post('/api/patient/reminders')
      .set('x-csrf-token', p1.csrfToken)
      .send({
        title: 'Morning Dose',
        isMedication: true,
        medicineName: 'Metformin',
        dosage: '500 mg after breakfast',
        frequency: 'DAILY',
        scheduledDate: '2026-12-04',
        scheduledTime: '08:00',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        timezone: 'UTC',
      });
    expect(createRes.status).toBe(201);
    const reminderId = createRes.body.reminder.id as string;
    expect(createRes.body.reminder.medicineName).toBe('Metformin');

    // Dispatch at 09:00 UTC on 2026-12-04 -> should fire once
    const run1 = await dispatchDueMedicationReminders({
      userId: p1.user.id,
      now: new Date('2026-12-04T09:00:00.000Z'),
    });
    expect(run1.dispatchedCount).toBe(1);

    // Second run same day -> deduplicated
    const run2 = await dispatchDueMedicationReminders({
      userId: p1.user.id,
      now: new Date('2026-12-04T10:00:00.000Z'),
    });
    expect(run2.dispatchedCount).toBe(0);

    // Log TAKEN and fetch history
    const logRes = await p1.agent
      .post(`/api/patient/reminders/${reminderId}/log`)
      .set('x-csrf-token', p1.csrfToken)
      .send({ status: 'TAKEN', notes: 'Taken with water' });
    expect(logRes.status).toBe(200);

    const historyRes = await p1.agent.get(`/api/patient/reminders/history?reminderId=${reminderId}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.history.length).toBeGreaterThanOrEqual(1);
    expect(historyRes.body.history[0].status).toBe('TAKEN');

    // Pause reminder
    const pauseRes = await p1.agent
      .patch(`/api/patient/reminders/${reminderId}`)
      .set('x-csrf-token', p1.csrfToken)
      .send({ status: 'PAUSED' });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.reminder.status).toBe('PAUSED');
  });

  it('dispatches upcoming appointment reminders without duplicates and skips cancelled appointments', async () => {
    const p1 = await createAndLoginPatient('apptp@example.com', '+15550001004', 'Appt Patient');
    const doc = await createAndLoginDoctor('apptd@example.com', '+15550002004', 'REG-2004');

    const now = new Date('2026-12-05T10:00:00.000Z');
    const startAt = new Date('2026-12-05T10:45:00.000Z');
    const endAt = new Date('2026-12-05T11:15:00.000Z');

    const upcomingAppt = await prisma.appointment.create({
      data: {
        patientId: p1.user.id,
        doctorId: doc.user.id,
        doctorName: doc.user.fullName,
        specialization: 'Internal Medicine',
        appointmentDate: startAt,
        startAt,
        endAt,
        timeLabel: '10:45 AM',
        mode: 'Video',
        consultationType: 'Video',
        status: AppointmentStatus.UPCOMING,
      },
    });

    await prisma.appointment.create({
      data: {
        patientId: p1.user.id,
        doctorId: doc.user.id,
        doctorName: doc.user.fullName,
        specialization: 'Internal Medicine',
        appointmentDate: startAt,
        startAt,
        endAt,
        timeLabel: '10:45 AM',
        mode: 'Video',
        consultationType: 'Video',
        status: AppointmentStatus.CANCELLED,
      },
    });

    const firstDispatch = await dispatchDueAppointmentReminders({ now });
    expect(firstDispatch.dispatchedCount).toBe(2); // 1 patient + 1 doctor for UPCOMING only

    const secondDispatch = await dispatchDueAppointmentReminders({ now });
    expect(secondDispatch.dispatchedCount).toBe(0); // Strict deduplication

    // Rescheduling updates startAt, so new reminder is eligible
    const newStartAt = new Date('2026-12-05T10:50:00.000Z');
    await prisma.appointment.update({
      where: { id: upcomingAppt.id },
      data: { startAt: newStartAt, appointmentDate: newStartAt },
    });

    const rescheduledDispatch = await dispatchDueAppointmentReminders({ now });
    expect(rescheduledDispatch.dispatchedCount).toBe(2);
  });

  it('enforces notification preferences and protects /api/notifications/dispatch', async () => {
    const p1 = await createAndLoginPatient('prefp@example.com', '+15550001005', 'Pref Patient');

    const prefUpdate = await p1.agent
      .put('/api/patient/notifications/preferences')
      .set('x-csrf-token', p1.csrfToken)
      .send({
        medicationReminders: false,
        reportNotifications: false,
        reminderLeadMinutes: 30,
        timezone: 'Asia/Kolkata',
      });
    expect(prefUpdate.status).toBe(200);
    expect(prefUpdate.body.preferences.reminderLeadMinutes).toBe(30);

    const suppressed = await createPatientNotification({
      userId: p1.user.id,
      type: NotificationType.MEDICATION,
      title: 'Should Be Suppressed',
      message: 'Suppressed by preference',
    });
    expect(suppressed).toBeNull();

    // Unauthenticated dispatch without CRON_SECRET -> 401
    const unauthDispatch = await request(app).get('/api/notifications/dispatch');
    expect(unauthDispatch.status).toBe(401);

    // Authenticated user dispatch -> 200
    const userDispatch = await p1.agent.get('/api/notifications/dispatch');
    expect(userDispatch.status).toBe(200);
    expect(userDispatch.body.scope).toBe('user');
  });
});
