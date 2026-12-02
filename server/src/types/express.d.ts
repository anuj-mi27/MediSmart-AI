import type { DoctorProfile, PatientProfile, User } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      authUser?: User & {
        doctorProfile: DoctorProfile | null;
        patientProfile?: PatientProfile | null;
      };
      authSession?: {
        id: string;
        userId: string;
        csrfToken: string;
        lastRotatedAt: Date;
        authMethod?: 'cookie' | 'bearer';
      };
    }
  }
}

export {};
