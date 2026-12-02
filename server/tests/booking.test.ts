import {
  AccountStatus,
  AppointmentStatus,
  DoctorVerificationStatus,
  Role,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { clearDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'BookingPhase6!2026';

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

function nextMondayYyyyMmDd(weeksAhead = 1): string {
  const now = new Date();
  const utcDay = now.getUTCDay();
  const daysUntilNextMonday = ((1 - utcDay + 7) % 7 || 7) + (weeksAhead - 1) * 7;
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilNextMonday)
  );
  return target.toISOString().slice(0, 10);
}

async function createAndLoginUser(params: {
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  accountStatus?: AccountStatus;
  doctorMeta?: {
    specialization: string;
    qualification: string;
    regNo: string;
    experience: number;
    clinicName?: string;
    verificationStatus: DoctorVerificationStatus;
    requiresApproval?: boolean;
  };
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
      role: params.role,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: params.accountStatus ?? AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
      ...(params.role === Role.PATIENT
        ? { patientProfile: { create: {} } }
        : {}),
      ...(params.role === Role.ADMIN
        ? { adminProfile: { create: {} } }
        : {}),
      ...(params.role === Role.DOCTOR && params.doctorMeta
        ? {
            doctorProfile: {
              create: {
                specialization: params.doctorMeta.specialization,
                qualification: params.doctorMeta.qualification,
                medicalRegistrationNumber: params.doctorMeta.regNo,
                experience: params.doctorMeta.experience,
                clinicName: params.doctorMeta.clinicName ?? 'MediSmart Care Clinic',
                clinicAddress: '100 Health Plaza',
                verificationStatus: params.doctorMeta.verificationStatus,
                requiresApproval: params.doctorMeta.requiresApproval ?? true,
                slotDurationMinutes: 30,
                bufferMinutes: 0,
                timezone: 'UTC',
              },
            },
          }
        : {}),
    },
  });

  if (params.accountStatus === AccountStatus.SUSPENDED) {
    return { user, agent: null as unknown as ReturnType<typeof request.agent>, csrf: '' };
  }

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/auth/login').send({
    email: params.email,
    password: STRONG_PW,
  });
  expect(loginRes.status).toBe(200);
  return { user, agent, csrf: loginRes.body.csrfToken as string };
}

describe('MediSmart AI Phase 6 — Appointment Booking & Scheduling Engine', () => {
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

  it('lists only verified & active doctors in discovery and computes backend slots with duration & buffer', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Alice Patient',
      email: 'alice.p6@example.com',
      phone: '+14155551001',
      role: Role.PATIENT,
    });

    const verifiedDoc = await createAndLoginUser({
      fullName: 'Dr. Elena Rostova',
      email: 'elena.doc@example.com',
      phone: '+14155551002',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'Cardiology',
        qualification: 'MD, FACC',
        regNo: 'REG-P6-001',
        experience: 14,
        clinicName: 'HeartCare Center',
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });

    await createAndLoginUser({
      fullName: 'Dr. Pending Clinician',
      email: 'pending.doc@example.com',
      phone: '+14155551003',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'Cardiology',
        qualification: 'MD',
        regNo: 'REG-P6-002',
        experience: 8,
        verificationStatus: DoctorVerificationStatus.PENDING,
      },
    });

    const suspendedDoc = await createAndLoginUser({
      fullName: 'Dr. Suspended Clinician',
      email: 'suspended.doc@example.com',
      phone: '+14155551004',
      role: Role.DOCTOR,
      accountStatus: AccountStatus.SUSPENDED,
      doctorMeta: {
        specialization: 'Neurology',
        qualification: 'MD',
        regNo: 'REG-P6-003',
        experience: 10,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });

    // Verified doctor sets Monday schedule with 30 min duration + 15 min buffer (09:00-11:00 -> 09:00, 09:45, 10:30)
    const availRes = await verifiedDoc.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', verifiedDoc.csrf)
      .send({
        slotDurationMinutes: 30,
        bufferMinutes: 15,
        timezone: 'UTC',
        slots: [
          {
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '11:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
        ],
      });
    expect(availRes.status).toBe(200);
    expect(availRes.body.weeklySlots).toHaveLength(1);

    // Discovery returns ONLY verified active doctor
    const listRes = await patient.agent.get('/api/doctors?specialization=Cardiology');
    expect(listRes.status).toBe(200);
    expect(listRes.body.doctors).toHaveLength(1);
    expect(listRes.body.doctors[0].doctorId).toBe(verifiedDoc.user.id);

    // Suspended doctor profile & slots cannot be viewed/booked
    const suspProfile = await patient.agent.get(`/api/doctors/${suspendedDoc.user.id}`);
    expect(suspProfile.status).toBe(404);

    // Slot generation respects duration + buffer on next Monday
    const monday = nextMondayYyyyMmDd(1);
    const slotsRes = await patient.agent.get(
      `/api/doctors/${verifiedDoc.user.id}/slots?date=${monday}`
    );
    expect(slotsRes.status).toBe(200);
    expect(slotsRes.body.slots.map((s: { startTime: string }) => s.startTime)).toEqual([
      '09:00',
      '09:45',
      '10:30',
    ]);
  });

  it('rejects overlapping/invalid availability ranges and protects active bookings on schedule edits or overrides', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Bob Patient',
      email: 'bob.p6@example.com',
      phone: '+14155551011',
      role: Role.PATIENT,
    });
    const doctor = await createAndLoginUser({
      fullName: 'Dr. Marcus Vance',
      email: 'marcus.doc@example.com',
      phone: '+14155551012',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'Dermatology',
        qualification: 'MD',
        regNo: 'REG-P6-010',
        experience: 9,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });

    // Reject start >= end
    const badRange = await doctor.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctor.csrf)
      .send({
        slots: [
          {
            dayOfWeek: 1,
            startTime: '14:00',
            endTime: '12:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
        ],
      });
    expect(badRange.status).toBe(400);
    expect(badRange.body.error.code).toBe('INVALID_AVAILABILITY_RANGE');

    // Reject overlapping slots
    const overlapRange = await doctor.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctor.csrf)
      .send({
        slots: [
          {
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '12:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
          {
            dayOfWeek: 1,
            startTime: '11:30',
            endTime: '14:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
        ],
      });
    expect(overlapRange.status).toBe(400);
    expect(overlapRange.body.error.code).toBe('OVERLAPPING_AVAILABILITY_SLOT');

    // Valid Monday slot saved
    const validSave = await doctor.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctor.csrf)
      .send({
        slotDurationMinutes: 30,
        bufferMinutes: 0,
        timezone: 'UTC',
        slots: [
          {
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '12:00',
            consultationMode: 'Video Only',
            isActive: true,
          },
        ],
      });
    expect(validSave.status).toBe(200);

    // Patient books Monday 09:00
    const monday = nextMondayYyyyMmDd(1);
    const bookRes = await patient.agent
      .post('/api/appointments')
      .set('X-CSRF-Token', patient.csrf)
      .send({
        doctorId: doctor.user.id,
        date: monday,
        startTime: '09:00',
        consultationType: 'Video Consultation',
      });
    expect(bookRes.status).toBe(201);

    // Doctor cannot remove Monday availability while an active booking exists
    const clearBlocked = await doctor.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctor.csrf)
      .send({ slots: [] });
    expect(clearBlocked.status).toBe(409);
    expect(clearBlocked.body.error.code).toBe('AVAILABILITY_CONFLICT_WITH_BOOKINGS');

    // Doctor cannot mark that specific Monday unavailable either
    const overrideBlocked = await doctor.agent
      .post('/api/doctor/availability/overrides')
      .set('X-CSRF-Token', doctor.csrf)
      .send({
        date: monday,
        isUnavailable: true,
        reason: 'Holiday',
      });
    expect(overrideBlocked.status).toBe(409);
  });

  it('prevents double booking atomically under concurrent requests using advisory lock', async () => {
    const patient1 = await createAndLoginUser({
      fullName: 'Patient One',
      email: 'p1.race@example.com',
      phone: '+14155551021',
      role: Role.PATIENT,
    });
    const patient2 = await createAndLoginUser({
      fullName: 'Patient Two',
      email: 'p2.race@example.com',
      phone: '+14155551022',
      role: Role.PATIENT,
    });
    const doctor = await createAndLoginUser({
      fullName: 'Dr. Race Guard',
      email: 'race.doc@example.com',
      phone: '+14155551023',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'Neurology',
        qualification: 'MD',
        regNo: 'REG-P6-020',
        experience: 11,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });

    await doctor.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctor.csrf)
      .send({
        slotDurationMinutes: 30,
        bufferMinutes: 0,
        timezone: 'UTC',
        slots: [
          {
            dayOfWeek: 1,
            startTime: '10:00',
            endTime: '12:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
        ],
      });

    const monday = nextMondayYyyyMmDd(1);

    const [res1, res2] = await Promise.all([
      patient1.agent
        .post('/api/appointments')
        .set('X-CSRF-Token', patient1.csrf)
        .send({
          doctorId: doctor.user.id,
          date: monday,
          startTime: '10:00',
          consultationType: 'Video Consultation',
          notes: 'First caller',
        }),
      patient2.agent
        .post('/api/appointments')
        .set('X-CSRF-Token', patient2.csrf)
        .send({
          doctorId: doctor.user.id,
          date: monday,
          startTime: '10:00',
          consultationType: 'Video Consultation',
          notes: 'Second concurrent caller',
        }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const countInDb = await prisma.appointment.count({
      where: {
        doctorId: doctor.user.id,
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.UPCOMING] },
      },
    });
    expect(countInDb).toBe(1);

    // Verify slot 10:00 is removed from remaining slots
    const remainingSlots = await patient2.agent.get(
      `/api/doctors/${doctor.user.id}/slots?date=${monday}`
    );
    expect(
      remainingSlots.body.slots.some((s: { startTime: string }) => s.startTime === '10:00')
    ).toBe(false);
  });

  it('supports confirm, reject, cancel, reschedule, notifications, audit logs, and blocks IDOR / unauthorized RBAC', async () => {
    const patientA = await createAndLoginUser({
      fullName: 'Patient Alpha',
      email: 'alpha.p6@example.com',
      phone: '+14155551031',
      role: Role.PATIENT,
    });
    const patientB = await createAndLoginUser({
      fullName: 'Patient Beta',
      email: 'beta.p6@example.com',
      phone: '+14155551032',
      role: Role.PATIENT,
    });
    const doctorA = await createAndLoginUser({
      fullName: 'Dr. Primary Care',
      email: 'doca.p6@example.com',
      phone: '+14155551033',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'General Medicine',
        qualification: 'MBBS, MD',
        regNo: 'REG-P6-030',
        experience: 12,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });
    const doctorB = await createAndLoginUser({
      fullName: 'Dr. Other Clinician',
      email: 'docb.p6@example.com',
      phone: '+14155551034',
      role: Role.DOCTOR,
      doctorMeta: {
        specialization: 'Pediatrics',
        qualification: 'MD',
        regNo: 'REG-P6-031',
        experience: 7,
        verificationStatus: DoctorVerificationStatus.VERIFIED,
      },
    });
    const admin = await createAndLoginUser({
      fullName: 'Platform Admin',
      email: 'admin.p6@example.com',
      phone: '+14155551035',
      role: Role.ADMIN,
    });

    await doctorA.agent
      .put('/api/doctor/availability')
      .set('X-CSRF-Token', doctorA.csrf)
      .send({
        slotDurationMinutes: 30,
        bufferMinutes: 0,
        timezone: 'UTC',
        slots: [
          {
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '12:00',
            consultationMode: 'Video & In-Person',
            isActive: true,
          },
        ],
      });

    const monday1 = nextMondayYyyyMmDd(1);
    const monday2 = nextMondayYyyyMmDd(2);

    // Doctor cannot book patient appointment via /api/appointments
    const docBookAttempt = await doctorB.agent
      .post('/api/appointments')
      .set('X-CSRF-Token', doctorB.csrf)
      .send({
        doctorId: doctorA.user.id,
        date: monday1,
        startTime: '09:00',
        consultationType: 'Video Consultation',
      });
    expect(docBookAttempt.status).toBe(403);

    // Patient A books 09:00 on monday1
    const bookRes = await patientA.agent
      .post('/api/appointments')
      .set('X-CSRF-Token', patientA.csrf)
      .send({
        doctorId: doctorA.user.id,
        date: monday1,
        startTime: '09:00',
        consultationType: 'Video Consultation',
        notes: 'Annual wellness check',
      });
    expect(bookRes.status).toBe(201);
    const aptId = bookRes.body.appointment.id as string;
    expect(bookRes.body.appointment.status).toBe('PENDING');

    // IDOR: Patient B cannot inspect or cancel Patient A's appointment
    const idorGet = await patientB.agent.get(`/api/patient/appointments/${aptId}`);
    expect(idorGet.status).toBe(404);
    const idorCancel = await patientB.agent
      .put(`/api/patient/appointments/${aptId}/cancel`)
      .set('X-CSRF-Token', patientB.csrf)
      .send({ reason: 'Malicious cancel', confirmed: true });
    expect(idorCancel.status).toBe(404);

    // IDOR: Doctor B cannot confirm Doctor A's appointment
    const docIdorConfirm = await doctorB.agent
      .put(`/api/doctor/appointments/${aptId}/confirm`)
      .set('X-CSRF-Token', doctorB.csrf);
    expect(docIdorConfirm.status).toBe(404);

    // Doctor A confirms appointment
    const confirmRes = await doctorA.agent
      .put(`/api/doctor/appointments/${aptId}/confirm`)
      .set('X-CSRF-Token', doctorA.csrf);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.appointment.status).toBe('UPCOMING');

    // Patient A reschedules atomically to monday2 at 10:30
    const reschedRes = await patientA.agent
      .put(`/api/patient/appointments/${aptId}/reschedule`)
      .set('X-CSRF-Token', patientA.csrf)
      .send({
        date: monday2,
        startTime: '10:30',
        consultationType: 'In-Person',
        reason: 'Work conflict',
      });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.appointment.rescheduledCount).toBe(1);
    expect(reschedRes.body.appointment.consultationType).toBe('In-Person');

    // Confirm again then complete
    const confirm2 = await doctorA.agent
      .put(`/api/doctor/appointments/${aptId}/confirm`)
      .set('X-CSRF-Token', doctorA.csrf);
    expect(confirm2.status).toBe(200);

    const completeRes = await doctorA.agent
      .put(`/api/doctor/appointments/${aptId}/complete`)
      .set('X-CSRF-Token', doctorA.csrf);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.appointment.status).toBe('COMPLETED');

    // Completed appointment cannot be cancelled
    const cancelCompleted = await patientA.agent
      .put(`/api/patient/appointments/${aptId}/cancel`)
      .set('X-CSRF-Token', patientA.csrf)
      .send({ reason: 'Too late', confirmed: true });
    expect(cancelCompleted.status).toBe(400);

    // Patient A books another slot, then cancels it; slot becomes free again
    const book2 = await patientA.agent
      .post('/api/appointments')
      .set('X-CSRF-Token', patientA.csrf)
      .send({
        doctorId: doctorA.user.id,
        date: monday1,
        startTime: '11:00',
        consultationType: 'Video Consultation',
      });
    expect(book2.status).toBe(201);

    const cancel2 = await patientA.agent
      .put(`/api/patient/appointments/${book2.body.appointment.id}/cancel`)
      .set('X-CSRF-Token', patientA.csrf)
      .send({ reason: 'Feeling better', confirmed: true });
    expect(cancel2.status).toBe(200);
    expect(cancel2.body.appointment.status).toBe('CANCELLED');
    expect(cancel2.body.appointment.cancellationReason).toBe('Feeling better');

    const slotsAfterCancel = await patientB.agent.get(
      `/api/doctors/${doctorA.user.id}/slots?date=${monday1}`
    );
    expect(
      slotsAfterCancel.body.slots.some(
        (s: { startTime: string }) => s.startTime === '11:00'
      )
    ).toBe(true);

    // Patient B books 11:30 and Doctor A rejects with reason
    const book3 = await patientB.agent
      .post('/api/appointments')
      .set('X-CSRF-Token', patientB.csrf)
      .send({
        doctorId: doctorA.user.id,
        date: monday1,
        startTime: '11:30',
        consultationType: 'Video Consultation',
      });
    expect(book3.status).toBe(201);
    const reject3 = await doctorA.agent
      .put(`/api/doctor/appointments/${book3.body.appointment.id}/reject`)
      .set('X-CSRF-Token', doctorA.csrf)
      .send({ reason: 'Referred to specialist' });
    expect(reject3.status).toBe(200);
    expect(reject3.body.appointment.status).toBe('REJECTED');

    // Admin views appointments with date range & detail endpoint (no private notes leaked)
    const adminList = await admin.agent.get(
      `/api/admin/appointments?status=COMPLETED&fromDate=${monday2}&toDate=${monday2}`
    );
    expect(adminList.status).toBe(200);
    expect(adminList.body.appointments).toHaveLength(1);
    expect(adminList.body.appointments[0].id).toBe(aptId);

    const adminDetail = await admin.agent.get(`/api/admin/appointments/${aptId}`);
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.appointment.id).toBe(aptId);
    expect(adminDetail.body.appointment.notes).toBeUndefined();

    // Verify notifications and audit logs were written
    const patientNotifs = await prisma.patientNotification.count({
      where: { userId: patientA.user.id },
    });
    const doctorNotifs = await prisma.doctorNotification.count({
      where: { userId: doctorA.user.id },
    });
    const auditBooked = await prisma.auditLog.count({
      where: { action: 'APPOINTMENT_BOOKED' },
    });
    expect(patientNotifs).toBeGreaterThanOrEqual(4);
    expect(doctorNotifs).toBeGreaterThanOrEqual(3);
    expect(auditBooked).toBeGreaterThanOrEqual(3);
  });
});
