-- Phase 9: AI Medical Report Analyzer tables and Supabase RLS policies
CREATE TYPE "ReportCategory" AS ENUM ('CBC', 'LIPID_PROFILE', 'THYROID_PROFILE', 'BLOOD_GLUCOSE', 'HBA1C', 'LFT', 'KFT', 'VITAMIN_B12', 'VITAMIN_D', 'GENERAL');
CREATE TYPE "ReportProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'NEEDS_CONFIRMATION', 'COMPLETED', 'FAILED');
CREATE TYPE "ReportResultStatus" AS ENUM ('NORMAL', 'HIGH', 'LOW', 'BORDERLINE', 'UNKNOWN');
CREATE TYPE "ExtractionMethod" AS ENUM ('PDF_TEXT', 'OCR', 'AI_VISION', 'MANUAL');
CREATE TYPE "ExtractionConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

CREATE TABLE "MedicalReport" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "reportType" "ReportCategory" NOT NULL DEFAULT 'GENERAL',
  "storageProvider" TEXT NOT NULL DEFAULT 'local',
  "storageKey" TEXT NOT NULL,
  "originalFilename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "sha256Hash" TEXT NOT NULL,
  "extractionMethod" "ExtractionMethod" NOT NULL DEFAULT 'PDF_TEXT',
  "extractionConfidence" "ExtractionConfidence" NOT NULL DEFAULT 'MEDIUM',
  "needsManualConfirmation" BOOLEAN NOT NULL DEFAULT false,
  "extractedText" TEXT,
  "processingStatus" "ReportProcessingStatus" NOT NULL DEFAULT 'PENDING',
  "errorMessage" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MedicalReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MedicalReportResult" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "testName" TEXT NOT NULL,
  "measuredValue" TEXT NOT NULL,
  "numericValue" DOUBLE PRECISION,
  "unit" TEXT NOT NULL DEFAULT '',
  "referenceRange" TEXT NOT NULL DEFAULT '',
  "refMin" DOUBLE PRECISION,
  "refMax" DOUBLE PRECISION,
  "status" "ReportResultStatus" NOT NULL DEFAULT 'UNKNOWN',
  "whatItMeasures" TEXT NOT NULL DEFAULT '',
  "englishExplanation" TEXT NOT NULL DEFAULT '',
  "hindiExplanation" TEXT NOT NULL DEFAULT '',
  "doctorQuestions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MedicalReportResult_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportAnalysis" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "overallSummaryEnglish" TEXT NOT NULL,
  "overallSummaryHindi" TEXT NOT NULL,
  "normalCount" INTEGER NOT NULL DEFAULT 0,
  "abnormalCount" INTEGER NOT NULL DEFAULT 0,
  "questionsForDoctor" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "disclaimer" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReportAnalysis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportAccessPermission" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "doctorId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReportAccessPermission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MedicalReport_storageKey_key" ON "MedicalReport"("storageKey");
CREATE INDEX "MedicalReport_patientId_deletedAt_createdAt_idx" ON "MedicalReport"("patientId", "deletedAt", "createdAt");
CREATE INDEX "MedicalReport_processingStatus_idx" ON "MedicalReport"("processingStatus");
CREATE INDEX "MedicalReportResult_reportId_idx" ON "MedicalReportResult"("reportId");
CREATE UNIQUE INDEX "ReportAnalysis_reportId_key" ON "ReportAnalysis"("reportId");
CREATE UNIQUE INDEX "ReportAccessPermission_reportId_doctorId_key" ON "ReportAccessPermission"("reportId", "doctorId");
CREATE INDEX "ReportAccessPermission_doctorId_isActive_idx" ON "ReportAccessPermission"("doctorId", "isActive");
CREATE INDEX "ReportAccessPermission_patientId_isActive_idx" ON "ReportAccessPermission"("patientId", "isActive");

ALTER TABLE "MedicalReport" ADD CONSTRAINT "MedicalReport_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MedicalReportResult" ADD CONSTRAINT "MedicalReportResult_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "MedicalReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportAnalysis" ADD CONSTRAINT "ReportAnalysis_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "MedicalReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportAccessPermission" ADD CONSTRAINT "ReportAccessPermission_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "MedicalReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportAccessPermission" ADD CONSTRAINT "ReportAccessPermission_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportAccessPermission" ADD CONSTRAINT "ReportAccessPermission_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enable Row Level Security (RLS) on Supabase PostgreSQL when auth schema is present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    ALTER TABLE "MedicalReport" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "MedicalReportResult" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "ReportAnalysis" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "ReportAccessPermission" ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;
