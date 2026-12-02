-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MedicalRecordCategory" ADD VALUE 'CONSULTATION';
ALTER TYPE "MedicalRecordCategory" ADD VALUE 'VACCINATION';
ALTER TYPE "MedicalRecordCategory" ADD VALUE 'DISCHARGE_SUMMARY';

-- DropIndex
DROP INDEX "MedicalRecord_patientId_category_idx";

-- AlterTable
ALTER TABLE "MedicalRecord" ADD COLUMN     "appointmentId" TEXT,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedByUserId" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "doctorId" TEXT,
ADD COLUMN     "fileSize" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "originalFilename" TEXT,
ADD COLUMN     "sha256Hash" TEXT,
ADD COLUMN     "storageKey" TEXT,
ADD COLUMN     "uploadedByUserId" TEXT;

-- CreateTable
CREATE TABLE "RecordAccessPermission" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "recordId" TEXT,
    "appointmentId" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'READ',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecordAccessPermission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecordAccessPermission_patientId_doctorId_isActive_idx" ON "RecordAccessPermission"("patientId", "doctorId", "isActive");

-- CreateIndex
CREATE INDEX "RecordAccessPermission_recordId_doctorId_isActive_idx" ON "RecordAccessPermission"("recordId", "doctorId", "isActive");

-- CreateIndex
CREATE INDEX "RecordAccessPermission_doctorId_isActive_idx" ON "RecordAccessPermission"("doctorId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "MedicalRecord_storageKey_key" ON "MedicalRecord"("storageKey");

-- CreateIndex
CREATE INDEX "MedicalRecord_patientId_deletedAt_category_idx" ON "MedicalRecord"("patientId", "deletedAt", "category");

-- CreateIndex
CREATE INDEX "MedicalRecord_doctorId_deletedAt_idx" ON "MedicalRecord"("doctorId", "deletedAt");

-- CreateIndex
CREATE INDEX "MedicalRecord_appointmentId_idx" ON "MedicalRecord"("appointmentId");

-- AddForeignKey
ALTER TABLE "MedicalRecord" ADD CONSTRAINT "MedicalRecord_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalRecord" ADD CONSTRAINT "MedicalRecord_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalRecord" ADD CONSTRAINT "MedicalRecord_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordAccessPermission" ADD CONSTRAINT "RecordAccessPermission_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordAccessPermission" ADD CONSTRAINT "RecordAccessPermission_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordAccessPermission" ADD CONSTRAINT "RecordAccessPermission_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "MedicalRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

