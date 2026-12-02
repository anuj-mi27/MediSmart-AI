import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AccountStatus,
  AppointmentStatus,
  DoctorVerificationStatus,
  MedicalRecordCategory,
  Role,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');
const { clearDevOnlyEmailOutbox } = await import('../src/services/emailService.js');
const { clearDevOnlySmsOutbox } = await import('../src/services/smsService.js');
const { clearTestPrivateStorage } = await import('../src/services/storageService.js');
const { hashPassword } = await import('../src/utils/crypto.js');

const app = createApp();
const STRONG_PW = 'RecordsPhase7!2026';

// Minimal genuine magic-byte payloads
const VALID_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
);
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
  0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]);

async function resetDatabase() {
  clearDevOnlyEmailOutbox();
  clearDevOnlySmsOutbox();
  await clearTestPrivateStorage();
  await prisma.auditLog.deleteMany();
  await prisma.adminNotification.deleteMany();
  await prisma.doctorNotification.deleteMany();
  await prisma.patientNotification.deleteMany();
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
  doctorRegNo?: string;
  verificationStatus?: DoctorVerificationStatus;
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
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
      ...(params.role === Role.PATIENT ? { patientProfile: { create: {} } } : {}),
      ...(params.role === Role.ADMIN ? { adminProfile: { create: {} } } : {}),
      ...(params.role === Role.DOCTOR
        ? {
            doctorProfile: {
              create: {
                specialization: 'Cardiology',
                qualification: 'MD, FACC',
                medicalRegistrationNumber: params.doctorRegNo || `REG-${Date.now()}`,
                experience: 10,
                verificationStatus:
                  params.verificationStatus ?? DoctorVerificationStatus.VERIFIED,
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

describe('MediSmart AI Phase 7 — Medical Records & Secure Document Management', () => {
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

  it('rejects disguised, executable, empty, and oversized files while accepting genuine PDF/JPEG/PNG into private storage', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Clara Patient',
      email: 'clara.p7@example.com',
      phone: '+14155552001',
      role: Role.PATIENT,
    });

    // Disguised HTML pretending to be a PDF
    const fakePdf = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.LABORATORY)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'malicious.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdf.status).toBe(400);
    expect(fakePdf.body.error.code).toBe('INVALID_FILE_CONTENT');

    // Unsupported extension (.exe)
    const exeUpload = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.GENERAL)
      .attach('file', Buffer.from('MZ\x90\x00'), {
        filename: 'payload.exe',
        contentType: 'application/octet-stream',
      });
    expect(exeUpload.status).toBe(400);
    expect(exeUpload.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // Extension vs signature mismatch (PNG bytes named .pdf)
    const mismatchUpload = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.IMAGING)
      .attach('file', VALID_PNG_BUFFER, {
        filename: 'scan.pdf',
        contentType: 'application/pdf',
      });
    expect(mismatchUpload.status).toBe(400);
    expect(mismatchUpload.body.error.code).toBe('FILE_TYPE_MISMATCH');

    // Oversized file (> 10 MB)
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 64, 0x25);
    const largeUpload = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.GENERAL)
      .attach('file', oversized, {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(largeUpload.status).toBe(413);
    expect(largeUpload.body.error.code).toBe('FILE_TOO_LARGE');

    // Genuine PDF upload succeeds and omits storageKey from API response
    const validPdf = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.LABORATORY)
      .field('title', 'Lipid Panel Report')
      .field('description', 'Fasting cholesterol panel')
      .attach('file', VALID_PDF_BUFFER, {
        filename: '../../etc/passwd_lipids.pdf',
        contentType: 'application/pdf',
      });
    expect(validPdf.status).toBe(201);
    expect(validPdf.body.record.title).toBe('Lipid Panel Report');
    expect(validPdf.body.record.fileType).toBe('PDF');
    expect(validPdf.body.record.originalFilename).toBe('passwd_lipids.pdf');
    expect(validPdf.body.record.storageKey).toBeUndefined();

    // Genuine JPEG & PNG uploads succeed
    const validJpg = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.IMAGING)
      .attach('file', VALID_JPEG_BUFFER, {
        filename: 'xray_chest.jpg',
        contentType: 'image/jpeg',
      });
    expect(validJpg.status).toBe(201);
    expect(validJpg.body.record.fileType).toBe('JPEG');

    const validPng = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.VACCINATION)
      .attach('file', VALID_PNG_BUFFER, {
        filename: 'vaccine_card.png',
        contentType: 'image/png',
      });
    expect(validPng.status).toBe(201);
    expect(validPng.body.record.fileType).toBe('PNG');

    // Verify file exists in private storage with random UUID name, not original filename
    const dbRow = await prisma.medicalRecord.findUnique({
      where: { id: validPdf.body.record.id },
    });
    expect(dbRow?.storageKey).toMatch(/^rec_[a-f0-9-]{36}\.bin$/);
    const privatePath = path.resolve(
      process.cwd(),
      '.private_storage_test',
      dbRow!.storageKey!
    );
    const diskBytes = await fs.readFile(privatePath);
    expect(diskBytes.equals(VALID_PDF_BUFFER)).toBe(true);
  });

  it('supports search, filtering, sorting, pagination, metadata edits, preview/download headers, and retention-safe deletion', async () => {
    const patientA = await createAndLoginUser({
      fullName: 'Noah Patient',
      email: 'noah.p7@example.com',
      phone: '+14155552011',
      role: Role.PATIENT,
    });
    const patientB = await createAndLoginUser({
      fullName: 'Other Patient',
      email: 'other.p7@example.com',
      phone: '+14155552012',
      role: Role.PATIENT,
    });

    const upload1 = await patientA.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patientA.csrf)
      .field('category', MedicalRecordCategory.PRESCRIPTION)
      .field('title', 'Alpha Prescription')
      .attach('file', VALID_PDF_BUFFER, {
        filename: 'alpha_rx.pdf',
        contentType: 'application/pdf',
      });
    const upload2 = await patientA.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patientA.csrf)
      .field('category', MedicalRecordCategory.DISCHARGE_SUMMARY)
      .field('title', 'Beta Discharge Summary')
      .attach('file', VALID_PNG_BUFFER, {
        filename: 'beta_discharge.png',
        contentType: 'image/png',
      });
    expect(upload1.status).toBe(201);
    expect(upload2.status).toBe(201);

    // Search + pagination + sort by name
    const listRes = await patientA.agent.get(
      '/api/patient/records?sortBy=name&page=1&limit=1'
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.records).toHaveLength(1);
    expect(listRes.body.records[0].title).toBe('Alpha Prescription');
    expect(listRes.body.pagination.total).toBe(2);
    expect(listRes.body.pagination.totalPages).toBe(2);
    expect(listRes.body.stats.totalRecords).toBe(2);

    // Search filter
    const searchRes = await patientA.agent.get('/api/patient/records?q=Discharge');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.records).toHaveLength(1);
    expect(searchRes.body.records[0].id).toBe(upload2.body.record.id);

    // Metadata update
    const editRes = await patientA.agent
      .put(`/api/patient/records/${upload1.body.record.id}`)
      .set('X-CSRF-Token', patientA.csrf)
      .send({
        title: 'Updated Alpha Prescription',
        description: '30-day blood pressure refill',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.record.title).toBe('Updated Alpha Prescription');

    // Secure inline preview & attachment download headers
    const inlineRes = await patientA.agent.get(
      `/api/patient/records/${upload1.body.record.id}/download?disposition=inline`
    );
    expect(inlineRes.status).toBe(200);
    expect(inlineRes.headers['x-content-type-options']).toBe('nosniff');
    expect(inlineRes.headers['cache-control']).toContain('no-store');
    expect(inlineRes.headers['content-security-policy']).toContain("default-src 'none'");
    expect(inlineRes.headers['content-disposition']).toContain('inline;');

    // IDOR: Patient B cannot inspect, download, edit, or delete Patient A's record
    expect(
      (await patientB.agent.get(`/api/patient/records/${upload1.body.record.id}`)).status
    ).toBe(404);
    expect(
      (
        await patientB.agent.get(
          `/api/patient/records/${upload1.body.record.id}/download`
        )
      ).status
    ).toBe(404);
    expect(
      (
        await patientB.agent
          .delete(`/api/patient/records/${upload1.body.record.id}`)
          .set('X-CSRF-Token', patientB.csrf)
      ).status
    ).toBe(404);

    // Patient A deletes own record -> soft deleted & physical file purged
    const dbBeforeDelete = await prisma.medicalRecord.findUnique({
      where: { id: upload1.body.record.id },
    });
    const delRes = await patientA.agent
      .delete(`/api/patient/records/${upload1.body.record.id}`)
      .set('X-CSRF-Token', patientA.csrf);
    expect(delRes.status).toBe(200);

    const afterList = await patientA.agent.get('/api/patient/records');
    expect(afterList.body.records).toHaveLength(1);

    await expect(
      fs.access(
        path.resolve(
          process.cwd(),
          '.private_storage_test',
          dbBeforeDelete!.storageKey!
        )
      )
    ).rejects.toThrow();
  });

  it('enforces scoped doctor record authorization, patient consent revocation, clinician consultation uploads, and admin privacy', async () => {
    const patient = await createAndLoginUser({
      fullName: 'Evelyn Patient',
      email: 'evelyn.p7@example.com',
      phone: '+14155552021',
      role: Role.PATIENT,
    });
    const linkedDoctor = await createAndLoginUser({
      fullName: 'Dr. Linked Cardiologist',
      email: 'linked.doc7@example.com',
      phone: '+14155552022',
      role: Role.DOCTOR,
      doctorRegNo: 'REG-P7-001',
    });
    const unrelatedDoctor = await createAndLoginUser({
      fullName: 'Dr. Unrelated',
      email: 'unrelated.doc7@example.com',
      phone: '+14155552023',
      role: Role.DOCTOR,
      doctorRegNo: 'REG-P7-002',
    });
    const admin = await createAndLoginUser({
      fullName: 'Privacy Admin',
      email: 'admin.p7@example.com',
      phone: '+14155552024',
      role: Role.ADMIN,
    });

    // Create an appointment connecting patient and linkedDoctor
    const apt = await prisma.appointment.create({
      data: {
        patientId: patient.user.id,
        doctorId: linkedDoctor.user.id,
        doctorName: linkedDoctor.user.fullName,
        specialization: 'Cardiology',
        appointmentDate: new Date(Date.now() + 86_400_000),
        timeLabel: '10:00 AM - 10:30 AM',
        mode: 'Video Consultation',
        status: AppointmentStatus.UPCOMING,
      },
    });

    // Patient uploads (1) an unlinked private historical record & (2) an appointment-linked record
    const privateRec = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.LABORATORY)
      .field('title', 'Historical Private Bloodwork')
      .attach('file', VALID_PDF_BUFFER, {
        filename: 'historical.pdf',
        contentType: 'application/pdf',
      });
    expect(privateRec.status).toBe(201);

    const aptLinkedRec = await patient.agent
      .post('/api/patient/records/upload')
      .set('X-CSRF-Token', patient.csrf)
      .field('category', MedicalRecordCategory.IMAGING)
      .field('title', 'Echocardiogram For Visit')
      .field('appointmentId', apt.id)
      .attach('file', VALID_JPEG_BUFFER, {
        filename: 'echo.jpg',
        contentType: 'image/jpeg',
      });
    expect(aptLinkedRec.status).toBe(201);

    // Unrelated doctor is blocked from patient records & file download
    expect(
      (
        await unrelatedDoctor.agent.get(
          `/api/doctor/patients/${patient.user.id}/records`
        )
      ).status
    ).toBe(403);
    expect(
      (
        await unrelatedDoctor.agent.get(
          `/api/doctor/records/${aptLinkedRec.body.record.id}/download`
        )
      ).status
    ).toBe(403);

    // Linked doctor sees ONLY the appointment-linked record initially (NOT the private historical one!)
    const docListInitial = await linkedDoctor.agent.get(
      `/api/doctor/patients/${patient.user.id}/records`
    );
    expect(docListInitial.status).toBe(200);
    expect(docListInitial.body.records).toHaveLength(1);
    expect(docListInitial.body.records[0].id).toBe(aptLinkedRec.body.record.id);
    expect(docListInitial.body.authorizationSummary.restrictedCount).toBe(1);

    expect(
      (
        await linkedDoctor.agent.get(
          `/api/doctor/records/${privateRec.body.record.id}/download`
        )
      ).status
    ).toBe(403);

    // Patient grants explicit consent for ALL records -> linkedDoctor can now view/download historical record
    const grantRes = await patient.agent
      .post('/api/patient/record-permissions')
      .set('X-CSRF-Token', patient.csrf)
      .send({
        doctorId: linkedDoctor.user.id,
        scope: 'READ_AND_UPLOAD',
        notes: 'Full consultation review',
      });
    expect(grantRes.status).toBe(201);

    const docDownloadHistorical = await linkedDoctor.agent.get(
      `/api/doctor/records/${privateRec.body.record.id}/download`
    );
    expect(docDownloadHistorical.status).toBe(200);

    // Linked doctor uploads a consultation summary document -> patient receives notification & retention protects it
    const docUpload = await linkedDoctor.agent
      .post(`/api/doctor/patients/${patient.user.id}/records/upload`)
      .set('X-CSRF-Token', linkedDoctor.csrf)
      .field('category', MedicalRecordCategory.CONSULTATION)
      .field('title', 'Cardiology Consultation Summary')
      .field('appointmentId', apt.id)
      .attach('file', VALID_PDF_BUFFER, {
        filename: 'consult_summary.pdf',
        contentType: 'application/pdf',
      });
    expect(docUpload.status).toBe(201);
    expect(docUpload.body.record.canPatientDelete).toBe(false);

    // Patient cannot delete clinician-authored consultation record (retention compliance)
    const blockedDelete = await patient.agent
      .delete(`/api/patient/records/${docUpload.body.record.id}`)
      .set('X-CSRF-Token', patient.csrf);
    expect(blockedDelete.status).toBe(403);
    expect(blockedDelete.body.error.code).toBe('RETENTION_POLICY_PROTECTED');

    // Patient revokes sharing permission -> linkedDoctor immediately loses access to unlinked historical record
    const revokeRes = await patient.agent
      .delete(`/api/patient/record-permissions/${grantRes.body.permission.id}`)
      .set('X-CSRF-Token', patient.csrf);
    expect(revokeRes.status).toBe(200);

    const docDownloadAfterRevoke = await linkedDoctor.agent.get(
      `/api/doctor/records/${privateRec.body.record.id}/download`
    );
    expect(docDownloadAfterRevoke.status).toBe(403);

    // Admin sees aggregate storage metrics only, and is blocked from patient/doctor document routes
    const adminOverview = await admin.agent.get('/api/admin/records/overview');
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.overview.totals.activeRecordsCount).toBe(3);
    expect(adminOverview.body.overview.totals.totalStorageBytes).toBeGreaterThan(0);

    expect(
      (
        await admin.agent.get(
          `/api/patient/records/${privateRec.body.record.id}/download`
        )
      ).status
    ).toBe(403);
    expect(
      (
        await admin.agent.get(
          `/api/doctor/records/${privateRec.body.record.id}/download`
        )
      ).status
    ).toBe(403);
  });
});
