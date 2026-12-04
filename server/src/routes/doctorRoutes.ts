import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
  requireVerifiedDoctor,
} from '../middleware/authMiddleware.js';
import {
  recordDownloadRateLimiter,
  recordUploadRateLimiter,
} from '../middleware/rateLimiters.js';
import { requireCsrfToken } from '../middleware/security.js';
import { handleSingleMedicalUpload } from '../middleware/uploadMiddleware.js';
import {
  downloadDoctorAuthorizedRecord,
  getDoctorAuthorizedRecordById,
  listDoctorPatientRecords,
  uploadDoctorConsultationDocument,
} from '../services/recordService.js';
import { uploadRecordMetadataSchema } from '../validation/recordSchemas.js';
import {
  addDoctorAvailabilitySlot,
  deleteDoctorAvailabilityOverride,
  deleteDoctorAvailabilitySlot,
  getDoctorAvailabilityConfig,
  replaceDoctorAvailability,
  upsertDoctorAvailabilityOverride,
} from '../services/availabilityService.js';
import {
  cancelDoctorAppointment,
  completeDoctorAppointment,
  confirmDoctorAppointment,
  rejectDoctorAppointment,
} from '../services/bookingService.js';
import {
  createAvailabilityOverrideSchema,
  createAvailabilitySlotSchema,
  doctorRejectOrCancelSchema,
  replaceDoctorAvailabilitySchema,
} from '../validation/bookingSchemas.js';
import {
  changeDoctorPassword,
  getDoctorAppointments,
  getDoctorAuthorizedPatients,
  getDoctorConsultations,
  getDoctorDashboard,
  getDoctorNotifications,
  getDoctorProfile,
  getDoctorSettings,
  getDoctorVerificationStatus,
  resubmitDoctorVerification,
  revokeOtherDoctorSession,
  submitDoctorDeletionRequest,
  updateDoctorNotifications,
  updateDoctorProfile,
  updateDoctorSettings,
} from '../services/doctorService.js';
import {
  doctorChangePasswordSchema,
  doctorDeletionRequestSchema,
  resubmitDoctorVerificationSchema,
  updateDoctorNotificationPreferencesSchema,
  updateDoctorNotificationsSchema,
  updateDoctorProfileSchema,
  updateDoctorSettingsSchema,
} from '../validation/doctorSchemas.js';
import {
  deleteDoctorNotification,
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
} from '../services/notificationService.js';

export const doctorRouter = Router();

// Base doctor portal access: authenticated, email+phone verified, and strictly Role.DOCTOR
doctorRouter.use(requireAuth, requireVerifiedAccount, requireRole(Role.DOCTOR));

doctorRouter.get('/dashboard', async (req, res, next) => {
  try {
    const data = await getDoctorDashboard(req.authUser!.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

doctorRouter.get('/profile', async (req, res, next) => {
  try {
    const profile = await getDoctorProfile(req.authUser!.id);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put('/profile', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateDoctorProfileSchema.parse(req.body);
    const profile = await updateDoctorProfile(req.authUser!.id, input, req);
    res.status(200).json({
      profile,
      message: 'Doctor profile updated successfully.',
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get('/verification-status', async (req, res, next) => {
  try {
    const verification = await getDoctorVerificationStatus(req.authUser!.id);
    res.status(200).json({ verification });
  } catch (err) {
    next(err);
  }
});

doctorRouter.post('/verification-status/resubmit', requireCsrfToken, async (req, res, next) => {
  try {
    const input = resubmitDoctorVerificationSchema.parse(req.body);
    const verification = await resubmitDoctorVerification(req.authUser!.id, input, req);
    res.status(200).json({
      verification,
      message: 'Updated credentials submitted for administrator review.',
    });
  } catch (err) {
    next(err);
  }
});

// Clinical-privilege endpoints require administrator verification (DoctorVerificationStatus.VERIFIED)
doctorRouter.get('/appointments', requireVerifiedDoctor, async (req, res, next) => {
  try {
    const appointments = await getDoctorAppointments(req.authUser!.id);
    res.status(200).json({
      appointments,
      moduleStatus: 'PHASE_6_ACTIVE',
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put(
  '/appointments/:id/confirm',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const appointment = await confirmDoctorAppointment(
        req.authUser!.id,
        String(req.params.id),
        req
      );
      res.status(200).json({
        appointment,
        message: 'Appointment confirmed.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.put(
  '/appointments/:id/reject',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = doctorRejectOrCancelSchema.parse(req.body);
      const appointment = await rejectDoctorAppointment(
        req.authUser!.id,
        String(req.params.id),
        input,
        req
      );
      res.status(200).json({
        appointment,
        message: 'Appointment request rejected.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.put(
  '/appointments/:id/cancel',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = doctorRejectOrCancelSchema.parse(req.body);
      const appointment = await cancelDoctorAppointment(
        req.authUser!.id,
        String(req.params.id),
        input,
        req
      );
      res.status(200).json({
        appointment,
        message: 'Appointment cancelled.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.put(
  '/appointments/:id/complete',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const appointment = await completeDoctorAppointment(
        req.authUser!.id,
        String(req.params.id),
        req
      );
      res.status(200).json({
        appointment,
        message: 'Appointment marked as completed.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.get('/availability', requireVerifiedDoctor, async (req, res, next) => {
  try {
    const availability = await getDoctorAvailabilityConfig(req.authUser!.id);
    res.status(200).json({
      ...availability,
      moduleStatus: 'PHASE_6_ACTIVE',
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put(
  '/availability',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = replaceDoctorAvailabilitySchema.parse(req.body);
      const availability = await replaceDoctorAvailability(req.authUser!.id, input, req);
      res.status(200).json({
        ...availability,
        message: 'Availability schedule updated successfully.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.post(
  '/availability/slots',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = createAvailabilitySlotSchema.parse(req.body);
      const availability = await addDoctorAvailabilitySlot(req.authUser!.id, input, req);
      res.status(201).json({
        ...availability,
        message: 'Availability window added.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.delete(
  '/availability/slots/:slotId',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const availability = await deleteDoctorAvailabilitySlot(
        req.authUser!.id,
        String(req.params.slotId),
        req
      );
      res.status(200).json({
        ...availability,
        message: 'Availability window removed.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.post(
  '/availability/overrides',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = createAvailabilityOverrideSchema.parse(req.body);
      const availability = await upsertDoctorAvailabilityOverride(
        req.authUser!.id,
        input,
        req
      );
      res.status(201).json({
        ...availability,
        message: 'Date exception saved.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.delete(
  '/availability/overrides/:overrideId',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const availability = await deleteDoctorAvailabilityOverride(
        req.authUser!.id,
        String(req.params.overrideId),
        req
      );
      res.status(200).json({
        ...availability,
        message: 'Date exception removed.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.delete(
  '/availability/:id',
  requireVerifiedDoctor,
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const availability = await deleteDoctorAvailabilitySlot(
        req.authUser!.id,
        String(req.params.id),
        req
      );
      res.status(200).json({
        ...availability,
        message: 'Availability window removed.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.get('/patients', requireVerifiedDoctor, async (req, res, next) => {
  try {
    const patients = await getDoctorAuthorizedPatients(req.authUser!.id);
    res.status(200).json({
      patients,
      moduleStatus: 'PHASE_7_ACTIVE',
      message:
        'Only patients with an explicit consultation, appointment, or record-sharing consent appear here.',
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get(
  '/patients/:patientId/records',
  requireVerifiedDoctor,
  async (req, res, next) => {
    try {
      const data = await listDoctorPatientRecords(
        req.authUser!.id,
        String(req.params.patientId),
        req
      );
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.post(
  '/patients/:patientId/records/upload',
  requireVerifiedDoctor,
  recordUploadRateLimiter,
  requireCsrfToken,
  handleSingleMedicalUpload,
  async (req, res, next) => {
    try {
      const input = uploadRecordMetadataSchema.parse(req.body);
      const record = await uploadDoctorConsultationDocument(
        req.authUser!.id,
        String(req.params.patientId),
        input,
        req.file,
        req
      );
      res.status(201).json({
        record,
        message: 'Consultation document uploaded and shared with patient.',
      });
    } catch (err) {
      next(err);
    }
  }
);

doctorRouter.get('/records/:id', requireVerifiedDoctor, async (req, res, next) => {
  try {
    const record = await getDoctorAuthorizedRecordById(
      req.authUser!.id,
      String(req.params.id),
      req
    );
    res.status(200).json({ record });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get(
  '/records/:id/download',
  requireVerifiedDoctor,
  recordDownloadRateLimiter,
  async (req, res, next) => {
    try {
      const disposition =
        req.query.disposition === 'inline' ? 'inline' : 'attachment';
      const file = await downloadDoctorAuthorizedRecord(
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

doctorRouter.get('/consultations', requireVerifiedDoctor, async (req, res, next) => {
  try {
    const consultations = await getDoctorConsultations(req.authUser!.id);
    res.status(200).json({
      consultations,
      moduleStatus: 'PHASE_4_READY',
      message: 'Consultation authoring and follow-up workflows expand in Phase 6 and Phase 7.',
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await getDoctorNotifications(req.authUser!.id);
    res.status(200).json({ notifications });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put('/notifications', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateDoctorNotificationsSchema.parse(req.body);
    const result = await updateDoctorNotifications(req.authUser!.id, input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

doctorRouter.delete('/notifications/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await deleteDoctorNotification(req.authUser!.id, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

doctorRouter.get('/notifications/preferences', async (req, res, next) => {
  try {
    const preferences = await getUserNotificationPreferences(req.authUser!.id);
    res.status(200).json({ preferences });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put('/notifications/preferences', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateDoctorNotificationPreferencesSchema.parse(req.body);
    const preferences = await updateUserNotificationPreferences(req.authUser!.id, input);
    res.status(200).json({ preferences, message: 'Notification preferences updated.' });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get('/settings', async (req, res, next) => {
  try {
    const settings = await getDoctorSettings(req.authUser!.id, req.authSession!.id);
    res.status(200).json({ settings });
  } catch (err) {
    next(err);
  }
});

doctorRouter.put('/settings', requireCsrfToken, async (req, res, next) => {
  try {
    const input = updateDoctorSettingsSchema.parse(req.body);
    const result = await updateDoctorSettings(req.authUser!.id, input, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

doctorRouter.delete('/sessions/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await revokeOtherDoctorSession(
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

doctorRouter.post('/change-password', requireCsrfToken, async (req, res, next) => {
  try {
    const input = doctorChangePasswordSchema.parse(req.body);
    const result = await changeDoctorPassword(req.authUser!.id, input, req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

doctorRouter.post('/account-deletion-request', requireCsrfToken, async (req, res, next) => {
  try {
    const input = doctorDeletionRequestSchema.parse(req.body);
    const result = await submitDoctorDeletionRequest(req.authUser!.id, input, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
