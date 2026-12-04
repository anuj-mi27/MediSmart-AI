import {
  AccountStatus,
  DoctorVerificationStatus,
  NotificationType,
  ReportCategory,
  ReportProcessingStatus,
  ReportResultStatus,
  Role,
} from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../config/prisma.js';
import { validateUploadedMedicalFile } from '../utils/fileValidation.js';
import { AppError } from '../utils/httpError.js';
import { recordAuditLog } from './auditService.js';
import {
  createDoctorNotification,
  createPatientNotification,
} from './notificationService.js';
import {
  REPORT_DISCLAIMER,
  analyzeConfirmedResults,
  analyzeMedicalReportFile,
} from './reportAnalyzerService.js';
import { privateStorage } from './storageService.js';

function getCtx(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

function serializeReport(report: {
  id: string;
  patientId: string;
  title: string;
  reportType: ReportCategory;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  extractionMethod: string;
  extractionConfidence: string;
  needsManualConfirmation: boolean;
  processingStatus: ReportProcessingStatus;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  results?: Array<{
    id: string;
    testName: string;
    measuredValue: string;
    numericValue: number | null;
    unit: string;
    referenceRange: string;
    refMin: number | null;
    refMax: number | null;
    status: ReportResultStatus;
    whatItMeasures: string;
    englishExplanation: string;
    hindiExplanation: string;
    doctorQuestions: string[];
  }>;
  analysis?: {
    provider: string;
    model: string;
    overallSummaryEnglish: string;
    overallSummaryHindi: string;
    normalCount: number;
    abnormalCount: number;
    questionsForDoctor: string[];
    disclaimer: string;
    createdAt: Date;
  } | null;
  permissions?: Array<{
    id: string;
    doctorId: string;
    isActive: boolean;
    grantedAt: Date;
    notes: string | null;
    doctor: {
      id: string;
      fullName: string;
      doctorProfile: {
        doctorCode: string | null;
        specialization: string;
      } | null;
    };
  }>;
}) {
  return {
    id: report.id,
    patientId: report.patientId,
    title: report.title,
    reportType: report.reportType,
    originalFilename: report.originalFilename,
    mimeType: report.mimeType,
    fileSize: report.fileSize,
    extractionMethod: report.extractionMethod,
    extractionConfidence: report.extractionConfidence,
    needsManualConfirmation: report.needsManualConfirmation,
    processingStatus: report.processingStatus,
    errorMessage: report.errorMessage,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    results: report.results ?? [],
    analysis: report.analysis
      ? {
          ...report.analysis,
          createdAt: report.analysis.createdAt.toISOString(),
        }
      : null,
    permissions: (report.permissions ?? []).map((p) => ({
      id: p.id,
      doctorId: p.doctorId,
      doctorName: p.doctor.fullName,
      doctorCode: p.doctor.doctorProfile?.doctorCode ?? null,
      specialization: p.doctor.doctorProfile?.specialization ?? '',
      isActive: p.isActive,
      grantedAt: p.grantedAt.toISOString(),
      notes: p.notes,
    })),
  };
}

export async function uploadAndAnalyzePatientReport(
  params: {
    patientId: string;
    file: Express.Multer.File | undefined;
    title: string;
    reportType: ReportCategory;
  },
  req: Request
) {
  const ctx = getCtx(req);
  if (!params.file) {
    throw new AppError(400, 'Please attach a PDF, JPG, or PNG medical report file.', 'EMPTY_UPLOAD_FILE');
  }
  const validated = validateUploadedMedicalFile(params.file);
  const stored = await privateStorage.saveFile(params.file!.buffer, {
    prefix: 'rep',
    contentType: validated.mimeType,
  });

  let report = await prisma.medicalReport.create({
    data: {
      patientId: params.patientId,
      title: params.title,
      reportType: params.reportType,
      storageProvider: stored.provider,
      storageKey: stored.storageKey,
      originalFilename: validated.sanitizedFilename,
      mimeType: validated.mimeType,
      fileSize: validated.fileSize,
      sha256Hash: validated.sha256Hash,
      processingStatus: ReportProcessingStatus.PROCESSING,
    },
  });

  try {
    const analyzed = await analyzeMedicalReportFile({
      buffer: params.file!.buffer,
      mimeType: validated.mimeType,
      reportType: params.reportType,
    });

    const normalCount = analyzed.results.filter((r) => r.status === 'NORMAL').length;
    const abnormalCount = analyzed.results.filter(
      (r) => r.status === 'HIGH' || r.status === 'LOW' || r.status === 'BORDERLINE'
    ).length;

    const nextStatus = analyzed.needsManualConfirmation
      ? ReportProcessingStatus.NEEDS_CONFIRMATION
      : ReportProcessingStatus.COMPLETED;

    report = await prisma.$transaction(async (tx) => {
      await tx.medicalReportResult.deleteMany({ where: { reportId: report.id } });
      if (analyzed.results.length > 0) {
        await tx.medicalReportResult.createMany({
          data: analyzed.results.map((r) => ({
            reportId: report.id,
            testName: r.testName,
            measuredValue: r.measuredValue,
            numericValue: r.numericValue ?? null,
            unit: r.unit ?? '',
            referenceRange: r.referenceRange ?? '',
            refMin: r.refMin ?? null,
            refMax: r.refMax ?? null,
            status: r.status as ReportResultStatus,
            whatItMeasures: r.whatItMeasures ?? '',
            englishExplanation: r.englishExplanation ?? '',
            hindiExplanation: r.hindiExplanation ?? '',
            doctorQuestions: r.doctorQuestions ?? [],
          })),
        });
      }

      await tx.reportAnalysis.upsert({
        where: { reportId: report.id },
        create: {
          reportId: report.id,
          provider: analyzed.provider,
          model: analyzed.model,
          overallSummaryEnglish: analyzed.overallSummaryEnglish,
          overallSummaryHindi: analyzed.overallSummaryHindi,
          normalCount,
          abnormalCount,
          questionsForDoctor: analyzed.questionsForDoctor,
          disclaimer: REPORT_DISCLAIMER,
        },
        update: {
          provider: analyzed.provider,
          model: analyzed.model,
          overallSummaryEnglish: analyzed.overallSummaryEnglish,
          overallSummaryHindi: analyzed.overallSummaryHindi,
          normalCount,
          abnormalCount,
          questionsForDoctor: analyzed.questionsForDoctor,
          disclaimer: REPORT_DISCLAIMER,
        },
      });

      return tx.medicalReport.update({
        where: { id: report.id },
        data: {
          extractionMethod: analyzed.extractionMethod,
          extractionConfidence: analyzed.extractionConfidence,
          needsManualConfirmation: analyzed.needsManualConfirmation,
          extractedText: analyzed.extractedText,
          processingStatus: nextStatus,
        },
        include: {
          results: true,
          analysis: true,
          permissions: {
            where: { isActive: true },
            include: {
              doctor: {
                select: {
                  id: true,
                  fullName: true,
                  doctorProfile: { select: { doctorCode: true, specialization: true } },
                },
              },
            },
          },
        },
      });
    });

    await recordAuditLog(
      'REPORT_UPLOADED_ANALYZED',
      { ...ctx, userId: params.patientId },
      { reportId: report.id, status: nextStatus }
    );

    await createPatientNotification({
      userId: params.patientId,
      type: NotificationType.REPORT,
      title: analyzed.needsManualConfirmation
        ? 'Medical Report Needs Confirmation'
        : 'Medical Report Analysis Ready',
      message: analyzed.needsManualConfirmation
        ? `"${report.title}" was processed, but some values need your manual confirmation.`
        : `AI explanation for "${report.title}" is now ready in English and Hindi.`,
      actionUrl: '/patient/report-explainer',
      metadata: { reportId: report.id, status: nextStatus },
    });

    return serializeReport(report);
  } catch (err) {
    await prisma.medicalReport
      .update({
        where: { id: report.id },
        data: {
          processingStatus: ReportProcessingStatus.FAILED,
          errorMessage: 'Automated analysis encountered an error. You may confirm values manually.',
          needsManualConfirmation: true,
        },
      })
      .catch(() => undefined);
    throw err;
  }
}

export async function listPatientReports(patientId: string) {
  const reports = await prisma.medicalReport.findMany({
    where: { patientId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: {
      results: true,
      analysis: true,
      permissions: {
        where: { isActive: true },
        include: {
          doctor: {
            select: {
              id: true,
              fullName: true,
              doctorProfile: { select: { doctorCode: true, specialization: true } },
            },
          },
        },
      },
    },
  });

  let normalCount = 0;
  let highCount = 0;
  let lowCount = 0;
  for (const r of reports) {
    for (const item of r.results) {
      if (item.status === 'NORMAL') normalCount++;
      else if (item.status === 'HIGH') highCount++;
      else if (item.status === 'LOW') lowCount++;
    }
  }

  const serialized = reports.map(serializeReport);
  const latestWithAnalysis = serialized.find((r) => r.analysis !== null) ?? null;

  return {
    reports: serialized,
    summary: {
      totalReports: serialized.length,
      completedReports: serialized.filter((r) => r.processingStatus === 'COMPLETED').length,
      needsConfirmationCount: serialized.filter((r) => r.needsManualConfirmation).length,
      normalCount,
      highCount,
      lowCount,
      latestAnalysis: latestWithAnalysis
        ? {
            reportId: latestWithAnalysis.id,
            title: latestWithAnalysis.title,
            createdAt: latestWithAnalysis.createdAt,
            overallSummaryEnglish: latestWithAnalysis.analysis!.overallSummaryEnglish,
            overallSummaryHindi: latestWithAnalysis.analysis!.overallSummaryHindi,
          }
        : null,
    },
  };
}

export async function getPatientReportDetail(patientId: string, reportId: string) {
  const report = await prisma.medicalReport.findFirst({
    where: { id: reportId, deletedAt: null },
    include: {
      results: true,
      analysis: true,
      permissions: {
        where: { isActive: true },
        include: {
          doctor: {
            select: {
              id: true,
              fullName: true,
              doctorProfile: { select: { doctorCode: true, specialization: true } },
            },
          },
        },
      },
    },
  });

  if (!report) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (report.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to access this report.', 'FORBIDDEN');
  }

  return serializeReport(report);
}

export async function confirmPatientReportResults(
  patientId: string,
  reportId: string,
  results: Array<{
    testName: string;
    measuredValue: string;
    unit?: string;
    referenceRange?: string;
  }>,
  req: Request
) {
  const ctx = getCtx(req);
  const existing = await prisma.medicalReport.findFirst({
    where: { id: reportId, deletedAt: null },
  });

  if (!existing) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (existing.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to modify this report.', 'FORBIDDEN');
  }

  const analyzed = await analyzeConfirmedResults({
    reportType: existing.reportType,
    confirmedResults: results,
  });

  const normalCount = analyzed.results.filter((r) => r.status === 'NORMAL').length;
  const abnormalCount = analyzed.results.filter(
    (r) => r.status === 'HIGH' || r.status === 'LOW' || r.status === 'BORDERLINE'
  ).length;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.medicalReportResult.deleteMany({ where: { reportId } });
    await tx.medicalReportResult.createMany({
      data: analyzed.results.map((r) => ({
        reportId,
        testName: r.testName,
        measuredValue: r.measuredValue,
        numericValue: r.numericValue ?? null,
        unit: r.unit ?? '',
        referenceRange: r.referenceRange ?? '',
        refMin: r.refMin ?? null,
        refMax: r.refMax ?? null,
        status: r.status as ReportResultStatus,
        whatItMeasures: r.whatItMeasures ?? '',
        englishExplanation: r.englishExplanation ?? '',
        hindiExplanation: r.hindiExplanation ?? '',
        doctorQuestions: r.doctorQuestions ?? [],
      })),
    });

    await tx.reportAnalysis.upsert({
      where: { reportId },
      create: {
        reportId,
        provider: analyzed.provider,
        model: analyzed.model,
        overallSummaryEnglish: analyzed.overallSummaryEnglish,
        overallSummaryHindi: analyzed.overallSummaryHindi,
        normalCount,
        abnormalCount,
        questionsForDoctor: analyzed.questionsForDoctor,
        disclaimer: REPORT_DISCLAIMER,
      },
      update: {
        provider: analyzed.provider,
        model: analyzed.model,
        overallSummaryEnglish: analyzed.overallSummaryEnglish,
        overallSummaryHindi: analyzed.overallSummaryHindi,
        normalCount,
        abnormalCount,
        questionsForDoctor: analyzed.questionsForDoctor,
        disclaimer: REPORT_DISCLAIMER,
      },
    });

    return tx.medicalReport.update({
      where: { id: reportId },
      data: {
        extractionMethod: analyzed.extractionMethod,
        extractionConfidence: analyzed.extractionConfidence,
        needsManualConfirmation: false,
        processingStatus: ReportProcessingStatus.COMPLETED,
        errorMessage: null,
      },
      include: {
        results: true,
        analysis: true,
        permissions: {
          where: { isActive: true },
          include: {
            doctor: {
              select: {
                id: true,
                fullName: true,
                doctorProfile: { select: { doctorCode: true, specialization: true } },
              },
            },
          },
        },
      },
    });
  });

  await recordAuditLog('REPORT_RESULTS_CONFIRMED', { ...ctx, userId: patientId }, { reportId });
  return serializeReport(updated);
}

export async function downloadPatientReportFile(
  patientId: string,
  reportId: string,
  disposition: 'inline' | 'attachment',
  req: Request
) {
  const ctx = getCtx(req);
  const report = await prisma.medicalReport.findFirst({
    where: { id: reportId, deletedAt: null },
  });

  if (!report) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (report.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to access this report.', 'FORBIDDEN');
  }

  const buffer = await privateStorage.readFile(report.storageKey, report.storageProvider);
  await recordAuditLog('REPORT_FILE_ACCESSED', { ...ctx, userId: patientId }, { reportId, disposition });

  return {
    buffer,
    mimeType: report.mimeType,
    filename: report.originalFilename,
    disposition,
  };
}

export async function grantReportDoctorPermission(
  patientId: string,
  reportId: string,
  doctorId: string,
  notes: string | undefined,
  req: Request
) {
  const ctx = getCtx(req);
  const [report, doctor] = await Promise.all([
    prisma.medicalReport.findFirst({ where: { id: reportId, deletedAt: null } }),
    prisma.user.findUnique({
      where: { id: doctorId },
      include: { doctorProfile: true },
    }),
  ]);

  if (!report) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (report.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to share this report.', 'FORBIDDEN');
  }

  if (
    !doctor ||
    doctor.role !== Role.DOCTOR ||
    doctor.accountStatus !== AccountStatus.ACTIVE ||
    !doctor.doctorProfile ||
    doctor.doctorProfile.verificationStatus !== DoctorVerificationStatus.VERIFIED
  ) {
    throw new AppError(400, 'Selected clinician is not eligible for report sharing.', 'INVALID_DOCTOR');
  }

  const permission = await prisma.reportAccessPermission.upsert({
    where: { reportId_doctorId: { reportId, doctorId } },
    create: {
      reportId,
      patientId,
      doctorId,
      isActive: true,
      notes: notes?.trim() || null,
    },
    update: {
      isActive: true,
      revokedAt: null,
      grantedAt: new Date(),
      notes: notes?.trim() || null,
    },
    include: {
      doctor: {
        select: {
          id: true,
          fullName: true,
          doctorProfile: { select: { doctorCode: true, specialization: true } },
        },
      },
    },
  });

  await recordAuditLog('REPORT_PERMISSION_GRANTED', { ...ctx, userId: patientId }, { reportId, doctorId });

  await createDoctorNotification({
    userId: doctorId,
    type: NotificationType.REPORT,
    title: 'New Patient Medical Report Shared',
    message: `A patient granted you permission to review "${report.title}".`,
    actionUrl: '/doctor/reports',
    metadata: { reportId, patientId },
  });

  return {
    id: permission.id,
    doctorId: permission.doctorId,
    doctorName: permission.doctor.fullName,
    doctorCode: permission.doctor.doctorProfile?.doctorCode ?? null,
    specialization: permission.doctor.doctorProfile?.specialization ?? '',
    isActive: permission.isActive,
    grantedAt: permission.grantedAt.toISOString(),
    notes: permission.notes,
  };
}

export async function revokeReportDoctorPermission(
  patientId: string,
  reportId: string,
  doctorId: string,
  req: Request
) {
  const ctx = getCtx(req);
  const report = await prisma.medicalReport.findFirst({ where: { id: reportId, deletedAt: null } });
  if (!report) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (report.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to manage sharing for this report.', 'FORBIDDEN');
  }

  await prisma.reportAccessPermission.updateMany({
    where: { reportId, doctorId, patientId, isActive: true },
    data: { isActive: false, revokedAt: new Date() },
  });

  await recordAuditLog('REPORT_PERMISSION_REVOKED', { ...ctx, userId: patientId }, { reportId, doctorId });
  return { message: 'Doctor access to this medical report has been revoked.' };
}

export async function softDeletePatientReport(patientId: string, reportId: string, req: Request) {
  const ctx = getCtx(req);
  const report = await prisma.medicalReport.findFirst({ where: { id: reportId, deletedAt: null } });
  if (!report) {
    throw new AppError(404, 'Medical report not found.', 'REPORT_NOT_FOUND');
  }
  if (report.patientId !== patientId) {
    throw new AppError(403, 'You do not have permission to delete this report.', 'FORBIDDEN');
  }

  await prisma.$transaction(async (tx) => {
    await tx.medicalReport.update({
      where: { id: reportId },
      data: { deletedAt: new Date() },
    });
    await tx.reportAccessPermission.updateMany({
      where: { reportId, isActive: true },
      data: { isActive: false, revokedAt: new Date() },
    });
  });

  await privateStorage.deleteFile(report.storageKey, report.storageProvider);
  await recordAuditLog('REPORT_DELETED', { ...ctx, userId: patientId }, { reportId });
  return { message: 'Medical report deleted.' };
}

// ============================================================================
// Verified Doctor Access (Strictly gated by explicit ReportAccessPermission)
// ============================================================================

export async function listDoctorSharedReports(doctorId: string) {
  const permissions = await prisma.reportAccessPermission.findMany({
    where: {
      doctorId,
      isActive: true,
      report: { deletedAt: null },
    },
    orderBy: { grantedAt: 'desc' },
    include: {
      patient: {
        select: {
          id: true,
          fullName: true,
          patientProfile: { select: { patientCode: true } },
        },
      },
      report: {
        include: {
          results: true,
          analysis: true,
        },
      },
    },
  });

  return permissions.map((p) => ({
    ...serializeReport(p.report),
    patientName: p.patient.fullName,
    patientCode: p.patient.patientProfile?.patientCode ?? null,
    sharedAt: p.grantedAt.toISOString(),
    shareNotes: p.notes,
  }));
}

export async function getDoctorSharedReportDetail(doctorId: string, reportId: string) {
  const permission = await prisma.reportAccessPermission.findFirst({
    where: {
      reportId,
      doctorId,
      isActive: true,
      report: { deletedAt: null },
    },
    include: {
      patient: {
        select: {
          id: true,
          fullName: true,
          patientProfile: { select: { patientCode: true } },
        },
      },
      report: {
        include: {
          results: true,
          analysis: true,
        },
      },
    },
  });

  if (!permission) {
    throw new AppError(
      403,
      'You do not have patient permission to view this medical report.',
      'REPORT_ACCESS_DENIED'
    );
  }

  return {
    ...serializeReport(permission.report),
    patientName: permission.patient.fullName,
    patientCode: permission.patient.patientProfile?.patientCode ?? null,
    sharedAt: permission.grantedAt.toISOString(),
    shareNotes: permission.notes,
  };
}

export async function downloadDoctorSharedReportFile(
  doctorId: string,
  reportId: string,
  disposition: 'inline' | 'attachment',
  req: Request
) {
  const ctx = getCtx(req);
  const permission = await prisma.reportAccessPermission.findFirst({
    where: {
      reportId,
      doctorId,
      isActive: true,
      report: { deletedAt: null },
    },
    include: { report: true },
  });

  if (!permission) {
    throw new AppError(
      403,
      'You do not have patient permission to access this medical report.',
      'REPORT_ACCESS_DENIED'
    );
  }

  const buffer = await privateStorage.readFile(
    permission.report.storageKey,
    permission.report.storageProvider
  );
  await recordAuditLog(
    'DOCTOR_REPORT_FILE_ACCESSED',
    { ...ctx, userId: doctorId, targetUserId: permission.patientId },
    { reportId, disposition }
  );

  return {
    buffer,
    mimeType: permission.report.mimeType,
    filename: permission.report.originalFilename,
    disposition,
  };
}
