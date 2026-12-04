import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
} from '../middleware/authMiddleware.js';
import {
  recordDownloadRateLimiter,
  recordUploadRateLimiter,
} from '../middleware/rateLimiters.js';
import { requireCsrfToken } from '../middleware/security.js';
import { handleSingleMedicalUpload } from '../middleware/uploadMiddleware.js';
import {
  changePatientPassword,
  createPatientReminder,
  deletePatientReminder,
  getPatientActiveSessions,
  getPatientAppointments,
  getPatientDashboard,
  getPatientNotifications,
  getPatientProfile,
  getPatientReminders,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  revokeOtherPatientSession,
  submitAccountDeletionRequest,
  updatePatientProfile,
  updatePatientReminder,
} from '../services/patientService.js';
import {
  deletePatientMedicalRecord,
  downloadPatientMedicalRecordFile,
  getPatientMedicalRecordById,
  grantPatientRecordPermission,
  listPatientMedicalRecords,
  listPatientRecordPermissions,
  revokePatientRecordPermission,
  updatePatientMedicalRecordMetadata,
  updatePatientRecordPermission,
  uploadPatientMedicalRecord,
} from '../services/recordService.js';
import {
  createRecordPermissionSchema,
  listPatientRecordsQuerySchema,
  updateRecordMetadataSchema,
  updateRecordPermissionSchema,
  uploadRecordMetadataSchema,
} from '../validation/recordSchemas.js';
import {
  cancelPatientAppointment,
  getPatientAppointmentById,
  reschedulePatientAppointment,
} from '../services/bookingService.js';
import {
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
} from '../validation/bookingSchemas.js';
import {
  changePasswordSchema,
  createReminderSchema,
  deletionRequestSchema,
  logReminderStatusSchema,
  updateNotificationPreferencesSchema,
  updatePatientProfileSchema,
  updateReminderSchema,
} from '../validation/patientSchemas.js';
import {
  deletePatientNotification,
  getUserNotificationPreferences,
  listMedicationReminderHistory,
  logMedicationReminderStatus,
  updateUserNotificationPreferences,
} from '../services/notificationService.js';

export const patientRouter = Router();

// Enforce authentication, full verification, and strict PATIENT role on all /api/patient/* endpoints
patientRouter.use(requireAuth, requireVerifiedAccount, requireRole(Role.PATIENT));

patientRouter.get('/dashboard', async (req, res, next) => {
  try {
    const data = await getPatientDashboard(req.authUser!.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/profile', async (req, res, next) => {
  try {
    const profile = await getPatientProfile(req.authUser!.id);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
});

patientRouter.put('/profile', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updatePatientProfileSchema.parse(req.body);
    const profile = await updatePatientProfile(req.authUser!.id, input, req);
    res.status(200).json({
      profile,
      message: 'Profile updated successfully.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/appointments', async (req, res, next) => {
  try {
    const appointments = await getPatientAppointments(req.authUser!.id);
    res.status(200).json({
      appointments,
      moduleStatus: 'PHASE_6_ACTIVE',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/appointments/:id', async (req, res, next) => {
  try {
    const appointment = await getPatientAppointmentById(
      req.authUser!.id,
      String(req.params.id)
    );
    res.status(200).json({ appointment });
  } catch (err) {
    next(err);
  }
});

patientRouter.put('/appointments/:id/cancel', requireCsrfToken, async (req, res, next) => {
  try {
    const input = cancelAppointmentSchema.parse(req.body);
    const appointment = await cancelPatientAppointment(
      req.authUser!.id,
      String(req.params.id),
      input,
      req
    );
    res.status(200).json({
      appointment,
      message: 'Appointment cancelled successfully.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.put('/appointments/:id/reschedule', requireCsrfToken, async (req, res, next) => {
  try {
    const input = rescheduleAppointmentSchema.parse(req.body);
    const appointment = await reschedulePatientAppointment(
      req.authUser!.id,
      String(req.params.id),
      input,
      req
    );
    res.status(200).json({
      appointment,
      message: 'Appointment rescheduled successfully.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/records', async (req, res, next) => {
  try {
    const query = listPatientRecordsQuerySchema.parse(req.query);
    const data = await listPatientMedicalRecords(req.authUser!.id, query);
    res.status(200).json({
      ...data,
      moduleStatus: 'PHASE_7_ACTIVE',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.post(
  '/records/upload',
  recordUploadRateLimiter,
  requireCsrfToken,
  handleSingleMedicalUpload,
  async (req, res, next) => {
    try {
      const metadata = uploadRecordMetadataSchema.parse(req.body);
      const record = await uploadPatientMedicalRecord(
        req.authUser!.id,
        metadata,
        req.file,
        req
      );
      res.status(201).json({
        record,
        message: 'Document uploaded and securely stored in your medical vault.',
      });
    } catch (err) {
      next(err);
    }
  }
);

patientRouter.get('/records/:id', async (req, res, next) => {
  try {
    const record = await getPatientMedicalRecordById(
      req.authUser!.id,
      String(req.params.id)
    );
    res.status(200).json({ record });
  } catch (err) {
    next(err);
  }
});

patientRouter.get(
  '/records/:id/download',
  recordDownloadRateLimiter,
  async (req, res, next) => {
    try {
      const disposition =
        req.query.disposition === 'inline' ? 'inline' : 'attachment';
      const file = await downloadPatientMedicalRecordFile(
        req.authUser!.id,
        String(req.params.id),
        disposition,
        req
      );

      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; sandbox"
      );
      res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, private'
      );
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${file.filename.replace(/"/g, '')}"`
      );
      res.status(200).send(file.buffer);
    } catch (err) {
      next(err);
    }
  }
);

patientRouter.put('/records/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateRecordMetadataSchema.parse(req.body);
    const record = await updatePatientMedicalRecordMetadata(
      req.authUser!.id,
      String(req.params.id),
      input,
      req
    );
    res.status(200).json({
      record,
      message: 'Medical record details updated.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.delete('/records/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await deletePatientMedicalRecord(
      req.authUser!.id,
      String(req.params.id),
      req
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/record-permissions', async (req, res, next) => {
  try {
    const data = await listPatientRecordPermissions(req.authUser!.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/record-permissions', requireCsrfToken, async (req, res, next) => {
  try {
    const input = createRecordPermissionSchema.parse(req.body);
    const permission = await grantPatientRecordPermission(
      req.authUser!.id,
      input,
      req
    );
    res.status(201).json({
      permission,
      message: 'Doctor access permission granted.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.put(
  '/record-permissions/:id',
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = updateRecordPermissionSchema.parse(req.body);
      const permission = await updatePatientRecordPermission(
        req.authUser!.id,
        String(req.params.id),
        input,
        req
      );
      res.status(200).json({
        permission,
        message: 'Record sharing permission updated.',
      });
    } catch (err) {
      next(err);
    }
  }
);

patientRouter.delete(
  '/record-permissions/:id',
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const result = await revokePatientRecordPermission(
        req.authUser!.id,
        String(req.params.id),
        req
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

patientRouter.get('/reminders', async (req, res, next) => {
  try {
    const reminders = await getPatientReminders(req.authUser!.id);
    res.status(200).json({ reminders });
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/reminders', requireCsrfToken, async (req, res, next) => {
  try {
    const input = createReminderSchema.parse(req.body);
    const reminder = await createPatientReminder(req.authUser!.id, input, req);
    res.status(201).json({
      reminder,
      message: 'Reminder saved to your account.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.patch('/reminders/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateReminderSchema.parse(req.body);
    const reminder = await updatePatientReminder(
      req.authUser!.id,
      String(req.params.id),
      input,
      req
    );
    res.status(200).json({
      reminder,
      message: 'Reminder updated.',
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.delete('/reminders/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await deletePatientReminder(req.authUser!.id, String(req.params.id), req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/reminders/history', async (req, res, next) => {
  try {
    const reminderId =
      typeof req.query.reminderId === 'string' && req.query.reminderId.trim()
        ? req.query.reminderId.trim()
        : undefined;
    const history = await listMedicationReminderHistory(req.authUser!.id, reminderId);
    res.status(200).json({ history });
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/reminders/:id/log', requireCsrfToken, async (req, res, next) => {
  try {
    const input = logReminderStatusSchema.parse(req.body);
    const entry = await logMedicationReminderStatus({
      userId: req.authUser!.id,
      reminderId: String(req.params.id),
      status: input.status,
      scheduledFor: input.scheduledFor,
      notes: input.notes,
    });
    res.status(200).json({ entry, message: `Reminder marked as ${input.status.toLowerCase()}.` });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await getPatientNotifications(req.authUser!.id);
    res.status(200).json({ notifications });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/notifications/preferences', async (req, res, next) => {
  try {
    const preferences = await getUserNotificationPreferences(req.authUser!.id);
    res.status(200).json({ preferences });
  } catch (err) {
    next(err);
  }
});

patientRouter.put('/notifications/preferences', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateNotificationPreferencesSchema.parse(req.body);
    const preferences = await updateUserNotificationPreferences(req.authUser!.id, input);
    res.status(200).json({ preferences, message: 'Notification preferences updated.' });
  } catch (err) {
    next(err);
  }
});

patientRouter.patch('/notifications/:id/read', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await markNotificationAsRead(req.authUser!.id, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/notifications/read-all', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await markAllNotificationsAsRead(req.authUser!.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.delete('/notifications/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await deletePatientNotification(req.authUser!.id, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/sessions', async (req, res, next) => {
  try {
    const sessions = await getPatientActiveSessions(req.authUser!.id, req.authSession!.id);
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
});

patientRouter.delete('/sessions/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await revokeOtherPatientSession(
      req.authUser!.id,
      String(req.params.id),
      req.authSession!.id,
      req
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/change-password', requireCsrfToken, async (req, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    const result = await changePatientPassword(req.authUser!.id, input, req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/account-deletion-request', requireCsrfToken, async (req, res, next) => {
  try {
    const input = deletionRequestSchema.parse(req.body);
    const result = await submitAccountDeletionRequest(req.authUser!.id, input, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
