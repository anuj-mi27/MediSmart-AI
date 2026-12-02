import cookieParser from 'cookie-parser';
import express from 'express';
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
import { protectedRouter } from './routes/protectedRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(enforceSameOriginOnMutations);
  app.use(attachOptionalSession);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'medismart-ai-auth',
      phase: 2,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/doctors', doctorDiscoveryRouter);
  app.use('/api/appointments', appointmentRouter);
  app.use('/api/patient', patientRouter);
  app.use('/api/doctor', doctorRouter);
  app.use('/api/admin', adminRouter);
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
