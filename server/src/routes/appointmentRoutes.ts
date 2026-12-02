import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
} from '../middleware/authMiddleware.js';
import { requireCsrfToken } from '../middleware/security.js';
import { createPatientAppointment } from '../services/bookingService.js';
import { createAppointmentSchema } from '../validation/bookingSchemas.js';

export const appointmentRouter = Router();

appointmentRouter.post(
  '/',
  requireAuth,
  requireVerifiedAccount,
  requireRole(Role.PATIENT),
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const input = createAppointmentSchema.parse(req.body);
      const appointment = await createPatientAppointment(req.authUser!.id, input, req);
      res.status(201).json({
        appointment,
        message:
          appointment.status === 'PENDING'
            ? 'Appointment request submitted and awaiting doctor confirmation.'
            : 'Appointment confirmed successfully.',
      });
    } catch (err) {
      next(err);
    }
  }
);
