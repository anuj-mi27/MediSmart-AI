import { ReportCategory } from '@prisma/client';
import { z } from 'zod';

export const uploadReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Report title must be at least 2 characters.')
    .max(150, 'Report title cannot exceed 150 characters.'),
  reportType: z.nativeEnum(ReportCategory).default(ReportCategory.GENERAL),
});

export const confirmReportResultsSchema = z.object({
  results: z
    .array(
      z.object({
        testName: z.string().trim().min(1, 'Test name is required.').max(150),
        measuredValue: z.string().trim().min(1, 'Measured value is required.').max(60),
        unit: z.string().trim().max(40).optional().default(''),
        referenceRange: z.string().trim().max(100).optional().default(''),
      })
    )
    .min(1, 'Please provide at least one laboratory result.')
    .max(60),
});

export const grantReportPermissionSchema = z.object({
  doctorId: z.string().trim().min(1, 'Doctor selection is required.'),
  notes: z.string().trim().max(300).optional(),
});
