import { Router } from 'express';
import { requireAuth, requireVerifiedAccount } from '../middleware/authMiddleware.js';
import { computeDoctorSlotsForDate } from '../services/availabilityService.js';
import {
  getVerifiedDoctorPublicProfile,
  listVerifiedDoctors,
} from '../services/bookingService.js';
import {
  doctorDiscoveryQuerySchema,
  doctorSlotsQuerySchema,
} from '../validation/bookingSchemas.js';

export const doctorDiscoveryRouter = Router();

// Verified account required for authenticated clinician discovery & slot lookup
doctorDiscoveryRouter.use(requireAuth, requireVerifiedAccount);

doctorDiscoveryRouter.get('/', async (req, res, next) => {
  try {
    const query = doctorDiscoveryQuerySchema.parse(req.query);
    const data = await listVerifiedDoctors(query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

doctorDiscoveryRouter.get('/:id', async (req, res, next) => {
  try {
    const doctor = await getVerifiedDoctorPublicProfile(String(req.params.id));
    res.status(200).json({ doctor });
  } catch (err) {
    next(err);
  }
});

doctorDiscoveryRouter.get('/:id/availability', async (req, res, next) => {
  try {
    const doctor = await getVerifiedDoctorPublicProfile(String(req.params.id));
    res.status(200).json({
      doctorId: doctor.doctorId,
      timezone: doctor.timezone,
      slotDurationMinutes: doctor.slotDurationMinutes,
      bufferMinutes: doctor.bufferMinutes,
      requiresApproval: doctor.requiresApproval,
      supportedModes: doctor.supportedModes,
      weeklyAvailability: doctor.weeklyAvailability,
      upcomingOverrides: doctor.upcomingOverrides,
    });
  } catch (err) {
    next(err);
  }
});

doctorDiscoveryRouter.get('/:id/slots', async (req, res, next) => {
  try {
    const query = doctorSlotsQuerySchema.parse(req.query);
    const result = await computeDoctorSlotsForDate(
      String(req.params.id),
      query.date,
      query.consultationType
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
