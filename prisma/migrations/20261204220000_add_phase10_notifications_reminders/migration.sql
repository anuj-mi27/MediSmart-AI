-- Phase 10: Smart Notification & Reminder System (Additive Migration)

-- Extend NotificationType enum safely
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MEDICATION';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'REPORT';

-- Extend PatientReminder for Smart Medication Reminders
ALTER TABLE "PatientReminder"
  ADD COLUMN IF NOT EXISTS "isMedication" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "medicineName" TEXT,
  ADD COLUMN IF NOT EXISTS "dosage" TEXT,
  ADD COLUMN IF NOT EXISTS "frequency" TEXT NOT NULL DEFAULT 'DAILY',
  ADD COLUMN IF NOT EXISTS "startDate" TEXT,
  ADD COLUMN IF NOT EXISTS "endDate" TEXT,
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS "lastTriggeredAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "PatientReminder_userId_isMedication_status_idx"
  ON "PatientReminder"("userId", "isMedication", "status");

-- Extend PatientNotification and DoctorNotification with optional actionUrl & metadata
ALTER TABLE "PatientNotification"
  ADD COLUMN IF NOT EXISTS "actionUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

ALTER TABLE "DoctorNotification"
  ADD COLUMN IF NOT EXISTS "actionUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

-- Create ReminderHistoryLog table
CREATE TABLE IF NOT EXISTS "ReminderHistoryLog" (
  "id" TEXT NOT NULL,
  "reminderId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "scheduledFor" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SENT',
  "notes" TEXT,
  "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ReminderHistoryLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReminderHistoryLog_reminderId_scheduledFor_key"
  ON "ReminderHistoryLog"("reminderId", "scheduledFor");

CREATE INDEX IF NOT EXISTS "ReminderHistoryLog_userId_triggeredAt_idx"
  ON "ReminderHistoryLog"("userId", "triggeredAt");

ALTER TABLE "ReminderHistoryLog"
  ADD CONSTRAINT "ReminderHistoryLog_reminderId_fkey"
  FOREIGN KEY ("reminderId") REFERENCES "PatientReminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReminderHistoryLog"
  ADD CONSTRAINT "ReminderHistoryLog_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create AppointmentReminderLog table for idempotent Vercel-safe scheduling
CREATE TABLE IF NOT EXISTS "AppointmentReminderLog" (
  "id" TEXT NOT NULL,
  "appointmentId" TEXT NOT NULL,
  "recipientUserId" TEXT NOT NULL,
  "recipientRole" "Role" NOT NULL,
  "intervalMinutes" INTEGER NOT NULL,
  "scheduledStartAt" TIMESTAMP(3) NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AppointmentReminderLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AppointmentReminderLog_appointmentId_recipientRole_intervalMinutes_scheduledStartAt_key"
  ON "AppointmentReminderLog"("appointmentId", "recipientRole", "intervalMinutes", "scheduledStartAt");

CREATE INDEX IF NOT EXISTS "AppointmentReminderLog_recipientUserId_sentAt_idx"
  ON "AppointmentReminderLog"("recipientUserId", "sentAt");

ALTER TABLE "AppointmentReminderLog"
  ADD CONSTRAINT "AppointmentReminderLog_appointmentId_fkey"
  FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create NotificationPreference table
CREATE TABLE IF NOT EXISTS "NotificationPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "appointmentNotifications" BOOLEAN NOT NULL DEFAULT true,
  "medicationReminders" BOOLEAN NOT NULL DEFAULT true,
  "reportNotifications" BOOLEAN NOT NULL DEFAULT true,
  "accountNotifications" BOOLEAN NOT NULL DEFAULT true,
  "inAppNotifications" BOOLEAN NOT NULL DEFAULT true,
  "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
  "reminderLeadMinutes" INTEGER NOT NULL DEFAULT 60,
  "timezone" TEXT NOT NULL DEFAULT 'UTC',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NotificationPreference_userId_key"
  ON "NotificationPreference"("userId");

ALTER TABLE "NotificationPreference"
  ADD CONSTRAINT "NotificationPreference_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enable Row Level Security on new tables (server uses service/postgres role)
ALTER TABLE "ReminderHistoryLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppointmentReminderLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationPreference" ENABLE ROW LEVEL SECURITY;
