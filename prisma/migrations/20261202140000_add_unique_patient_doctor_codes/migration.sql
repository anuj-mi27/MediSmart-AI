-- Add unique human-readable Patient ID (PT-YYYY-XXXXXX) and Doctor ID (DR-YYYY-XXXXXX)
ALTER TABLE "PatientProfile" ADD COLUMN IF NOT EXISTS "patientCode" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "PatientProfile_patientCode_key" ON "PatientProfile"("patientCode");

ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "doctorCode" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "DoctorProfile_doctorCode_key" ON "DoctorProfile"("doctorCode");
