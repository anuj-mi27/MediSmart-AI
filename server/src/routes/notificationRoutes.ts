import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  dispatchDueAppointmentReminders,
  dispatchDueMedicationReminders,
} from '../services/notificationService.js';

export const notificationRouter = Router();

async function handleDispatch(
  authHeader: string | undefined,
  authUser: { id: string; role: Role } | undefined
) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const isCronAuthorized =
    Boolean(cronSecret) &&
    typeof authHeader === 'string' &&
    authHeader.trim() === `Bearer ${cronSecret}`;

  if (isCronAuthorized) {
    const [appointmentResult, medicationResult] = await Promise.all([
      dispatchDueAppointmentReminders(),
      dispatchDueMedicationReminders(),
    ]);
    return {
      scope: 'global',
      appointmentRemindersDispatched: appointmentResult.dispatchedCount,
      medicationRemindersDispatched: medicationResult.dispatchedCount,
    };
  }

  if (!authUser) {
    return null;
  }

  const appointmentResult = await dispatchDueAppointmentReminders({ userId: authUser.id });
  const medicationResult =
    authUser.role === Role.PATIENT
      ? await dispatchDueMedicationReminders({ userId: authUser.id })
      : { dispatchedCount: 0 };

  return {
    scope: 'user',
    appointmentRemindersDispatched: appointmentResult.dispatchedCount,
    medicationRemindersDispatched: medicationResult.dispatchedCount,
  };
}

notificationRouter.get('/dispatch', async (req, res, next) => {
  try {
    const result = await handleDispatch(req.get('authorization'), req.authUser);
    if (!result) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication or valid cron secret is required.',
        },
      });
      return;
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/dispatch', async (req, res, next) => {
  try {
    const result = await handleDispatch(req.get('authorization'), req.authUser);
    if (!result) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication or valid cron secret is required.',
        },
      });
      return;
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
