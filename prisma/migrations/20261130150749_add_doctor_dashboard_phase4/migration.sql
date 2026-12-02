-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'FOLLOW_UP_REQUIRED');

-- AlterEnum
ALTER TYPE "AppointmentStatus" ADD VALUE 'PENDING';

-- AlterEnum
ALTER TYPE "DoctorVerificationStatus" ADD VALUE 'NEEDS_ADDITIONAL_INFO';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "doctorId" TEXT;

-- AlterTable
ALTER TABLE "DoctorProfile" ADD COLUMN     "appointmentNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "biography" TEXT,
ADD COLUMN     "clinicAddress" TEXT,
ADD COLUMN     "consultationInfo" TEXT,
ADD COLUMN     "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN     "emailNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "profilePhotoUrl" TEXT,
ADD COLUMN     "resubmittedAt" TIMESTAMP(3),
ADD COLUMN     "verificationNotes" TEXT;

-- CreateTable
CREATE TABLE "ConsultationNote" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "subjectiveNotes" TEXT,
    "assessment" TEXT,
    "followUpNotes" TEXT,
    "status" "ConsultationStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'GENERAL',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsultationNote_doctorId_status_idx" ON "ConsultationNote"("doctorId", "status");

-- CreateIndex
CREATE INDEX "ConsultationNote_patientId_idx" ON "ConsultationNote"("patientId");

-- CreateIndex
CREATE INDEX "DoctorNotification_userId_isRead_idx" ON "DoctorNotification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "DoctorNotification_userId_createdAt_idx" ON "DoctorNotification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_status_idx" ON "Appointment"("doctorId", "status");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_appointmentDate_idx" ON "Appointment"("doctorId", "appointmentDate");

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationNote" ADD CONSTRAINT "ConsultationNote_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationNote" ADD CONSTRAINT "ConsultationNote_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorNotification" ADD CONSTRAINT "DoctorNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
