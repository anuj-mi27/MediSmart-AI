import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
  requireVerifiedDoctor,
} from '../middleware/authMiddleware.js';
import { recordUploadRateLimiter } from '../middleware/rateLimiters.js';
import { requireCsrfToken } from '../middleware/security.js';
import { handleSingleMedicalUpload } from '../middleware/uploadMiddleware.js';
import {
  confirmPatientReportResults,
  downloadDoctorSharedReportFile,
  downloadPatientReportFile,
  getDoctorSharedReportDetail,
  getPatientReportDetail,
  grantReportDoctorPermission,
  listDoctorSharedReports,
  listPatientReports,
  revokeReportDoctorPermission,
  softDeletePatientReport,
  uploadAndAnalyzePatientReport,
} from '../services/reportService.js';
import {
  confirmReportResultsSchema,
  grantReportPermissionSchema,
  uploadReportSchema,
} from '../validation/reportSchemas.js';

export const patientReportRouter = Router();
patientReportRouter.use(requireAuth, requireVerifiedAccount, requireRole(Role.PATIENT));

patientReportRouter.post(
  '/upload',
  requireCsrfToken,
  recordUploadRateLimiter,
  handleSingleMedicalUpload,
  async (req, res, next) => {
    try {
      const input = uploadReportSchema.parse(req.body);
      const report = await uploadAndAnalyzePatientReport(
        {
          patientId: req.authUser!.id,
          file: req.file,
          title: input.title,
          reportType: input.reportType,
        },
        req
      );
      res.status(201).json({ report, message: 'Medical report uploaded and processed.' });
    } catch (err) {
      next(err);
    }
  }
);

patientReportRouter.get('/', async (req, res, next) => {
  try {
    const data = await listPatientReports(req.authUser!.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

patientReportRouter.get('/:id', async (req, res, next) => {
  try {
    const report = await getPatientReportDetail(req.authUser!.id, req.params.id);
    res.status(200).json({ report });
  } catch (err) {
    next(err);
  }
});

patientReportRouter.patch('/:id/confirm', requireCsrfToken, async (req, res, next) => {
  try {
    const input = confirmReportResultsSchema.parse(req.body);
    const report = await confirmPatientReportResults(
      req.authUser!.id,
      String(req.params.id),
      input.results,
      req
    );
    res.status(200).json({ report, message: 'Report values confirmed and analyzed.' });
  } catch (err) {
    next(err);
  }
});

patientReportRouter.get('/:id/download', async (req, res, next) => {
  try {
    const disposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';
    const doc = await downloadPatientReportFile(
      req.authUser!.id,
      req.params.id,
      disposition,
      req
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${doc.disposition}; filename="${doc.filename.replace(/"/g, '')}"`
    );
    res.status(200).send(doc.buffer);
  } catch (err) {
    next(err);
  }
});

patientReportRouter.post('/:id/permissions', requireCsrfToken, async (req, res, next) => {
  try {
    const input = grantReportPermissionSchema.parse(req.body);
    const permission = await grantReportDoctorPermission(
      req.authUser!.id,
      String(req.params.id),
      input.doctorId,
      input.notes,
      req
    );
    res.status(200).json({ permission, message: 'Report access granted to doctor.' });
  } catch (err) {
    next(err);
  }
});

patientReportRouter.delete(
  '/:id/permissions/:doctorId',
  requireCsrfToken,
  async (req, res, next) => {
    try {
      const result = await revokeReportDoctorPermission(
        req.authUser!.id,
        String(req.params.id),
        String(req.params.doctorId),
        req
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

patientReportRouter.delete('/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await softDeletePatientReport(req.authUser!.id, String(req.params.id), req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export const doctorReportRouter = Router();
doctorReportRouter.use(requireAuth, requireVerifiedAccount, requireVerifiedDoctor);

doctorReportRouter.get('/', async (req, res, next) => {
  try {
    const reports = await listDoctorSharedReports(req.authUser!.id);
    res.status(200).json({ reports });
  } catch (err) {
    next(err);
  }
});

doctorReportRouter.get('/:id', async (req, res, next) => {
  try {
    const report = await getDoctorSharedReportDetail(req.authUser!.id, req.params.id);
    res.status(200).json({ report });
  } catch (err) {
    next(err);
  }
});

doctorReportRouter.get('/:id/download', async (req, res, next) => {
  try {
    const disposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';
    const doc = await downloadDoctorSharedReportFile(
      req.authUser!.id,
      req.params.id,
      disposition,
      req
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${doc.disposition}; filename="${doc.filename.replace(/"/g, '')}"`
    );
    res.status(200).send(doc.buffer);
  } catch (err) {
    next(err);
  }
});
