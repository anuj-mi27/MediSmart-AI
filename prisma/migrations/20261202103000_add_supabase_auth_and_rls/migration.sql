-- Add Supabase Auth user ID reference and make local passwordHash nullable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "supabaseUserId" TEXT;
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "User_supabaseUserId_key" ON "User"("supabaseUserId");

-- Enable Row Level Security (RLS) on Supabase PostgreSQL when the Supabase auth schema is present.
-- Prisma connects as the database owner (BYPASSRLS), while direct PostgREST anon/authenticated access is restricted.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "PatientProfile" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "DoctorProfile" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "AdminProfile" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "Appointment" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "MedicalRecord" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "RecordAccessPermission" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "PatientReminder" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "ConsultationNote" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "AIConversation" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "AIMessage" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "VerificationToken" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "PhoneVerification" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "PasswordReset" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Users can view own profile" ON "User";
    CREATE POLICY "Users can view own profile" ON "User"
      FOR SELECT
      TO authenticated
      USING (auth.uid()::text = "supabaseUserId");

    DROP POLICY IF EXISTS "Patients can view own profile" ON "PatientProfile";
    CREATE POLICY "Patients can view own profile" ON "PatientProfile"
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM "User" u
          WHERE u.id = "PatientProfile"."userId"
            AND u."supabaseUserId" = auth.uid()::text
        )
      );

    DROP POLICY IF EXISTS "Doctors can view own profile" ON "DoctorProfile";
    CREATE POLICY "Doctors can view own profile" ON "DoctorProfile"
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM "User" u
          WHERE u.id = "DoctorProfile"."userId"
            AND u."supabaseUserId" = auth.uid()::text
        )
      );
  END IF;
END $$;
