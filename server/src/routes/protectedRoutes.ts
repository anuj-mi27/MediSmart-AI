import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
  requireVerifiedDoctor,
} from '../middleware/authMiddleware.js';
import { requireCsrfToken } from '../middleware/security.js';
import { toPublicUserDto } from '../services/authService.js';

export const protectedRouter = Router();

protectedRouter.get(
  '/patient',
  requireAuth,
  requireVerifiedAccount,
  requireRole(Role.PATIENT),
  (req, res) => {
    res.status(200).json({
      scope: 'PATIENT',
      message: 'Verified patient access confirmed. Full patient dashboard arrives in Phase 3.',
      user: toPublicUserDto(req.authUser!),
    });
  }
);

protectedRouter.post(
  '/patient/ping',
  requireAuth,
  requireCsrfToken,
  requireVerifiedAccount,
  requireRole(Role.PATIENT),
  (_req, res) => {
    res.status(200).json({ ok: true, scope: 'PATIENT' });
  }
);

protectedRouter.get(
  '/doctor',
  requireAuth,
  requireVerifiedAccount,
  requireVerifiedDoctor,
  (req, res) => {
    res.status(200).json({
      scope: 'DOCTOR',
      message: 'Verified clinician access confirmed. Full doctor workspace arrives in Phase 3.',
      user: toPublicUserDto(req.authUser!),
    });
  }
);

protectedRouter.get(
  '/admin',
  requireAuth,
  requireVerifiedAccount,
  requireRole(Role.ADMIN),
  (req, res) => {
    res.status(200).json({
      scope: 'ADMIN',
      message: 'Administrator access confirmed. Admin verification console arrives in Phase 3.',
      user: toPublicUserDto(req.authUser!),
    });
  }
);
