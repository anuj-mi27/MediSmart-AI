import type { DoctorProfile, User } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      authUser?: User & { doctorProfile: DoctorProfile | null };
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
