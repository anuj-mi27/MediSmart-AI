import cookieParser from 'cookie-parser';
import express from 'express';
import { missingCriticalEnvVars } from './config/env.js';
import { prisma } from './config/prisma.js';
import { attachOptionalSession } from './middleware/authMiddleware.js';
import { errorHandler } from './middleware/errorHandler.js';
import {
  corsMiddleware,
  enforceSameOriginOnMutations,
  helmetMiddleware,
} from './middleware/security.js';
import { adminRouter } from './routes/adminRoutes.js';
import { aiRouter } from './routes/aiRoutes.js';
import { appointmentRouter } from './routes/appointmentRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { doctorDiscoveryRouter } from './routes/doctorDiscoveryRoutes.js';
import { doctorRouter } from './routes/doctorRoutes.js';
import { patientRouter } from './routes/patientRoutes.js';
import { notificationRouter } from './routes/notificationRoutes.js';
import { protectedRouter } from './routes/protectedRoutes.js';
import { doctorReportRouter, patientReportRouter } from './routes/reportRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(enforceSameOriginOnMutations);

  app.get('/api/health', async (req, res) => {
    const isMisconfigured = missingCriticalEnvVars.length > 0;
    let databaseStatus: 'not_checked' | 'connected' | 'unavailable' = 'not_checked';

    if (req.query.db === '1') {
      if (missingCriticalEnvVars.includes('DATABASE_URL')) {
        databaseStatus = 'unavailable';
      } else {
        try {
          await prisma.$queryRaw`SELECT 1`;
          databaseStatus = 'connected';
        } catch {
          databaseStatus = 'unavailable';
        }
      }
    }

    res.status(isMisconfigured || databaseStatus === 'unavailable' ? 503 : 200).json({
      status: isMisconfigured ? 'misconfigured' : 'ok',
      service: 'medismart-ai-api',
      database: databaseStatus,
      ...(isMisconfigured ? { missingEnvVars: missingCriticalEnvVars } : {}),
    });
  });

  // Fail safely with explicit JSON diagnostic error if core database/secret env vars are missing
  app.use('/api', (req, res, next) => {
    if (req.path === '/health') {
      return next();
    }
    if (missingCriticalEnvVars.length > 0) {
      res.status(503).json({
        error: {
          code: 'SERVER_CONFIG_INCOMPLETE',
          message: `Server configuration is incomplete. Set required environment variables: ${missingCriticalEnvVars.join(', ')}.`,
        },
      });
      return;
    }
    return next();
  });

  app.use(attachOptionalSession);

  app.use('/api/auth', authRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/doctors', doctorDiscoveryRouter);
  app.use('/api/appointments', appointmentRouter);
  app.use('/api/patient', patientRouter);
  app.use('/api/doctor/reports', doctorReportRouter);
  app.use('/api/doctor', doctorRouter);
  app.use('/api/reports', patientReportRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/protected', protectedRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
