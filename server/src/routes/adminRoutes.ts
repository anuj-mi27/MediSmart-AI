import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
} from '../middleware/authMiddleware.js';
import { requireCsrfToken } from '../middleware/security.js';
import { getAdminAppointmentDetails } from '../services/bookingService.js';
import { getAdminRecordsOverview } from '../services/recordService.js';
import {
  changeAdminPassword,
  getAdminAnalytics,
  getAdminDashboard,
  getAdminDoctorById,
  getAdminDoctorDocument,
  getAdminNotifications,
  getAdminPendingDoctors,
  getAdminSettings,
  getAdminUserById,
  listAdminAppointments,
  listAdminAuditLogs,
  listAdminDoctors,
  listAdminUsers,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  rejectDoctorByAdmin,
  requestDoctorInfoByAdmin,
  revokeOtherAdminSession,
  updateAdminSettings,
  updateAdminUserAccountStatus,
  verifyDoctorByAdmin,
} from '../services/adminService.js';
import {
  adminAppointmentsQuerySchema,
  adminAuditLogsQuerySchema,
  adminChangePasswordSchema,
  adminDoctorReasonSchema,
  adminDoctorsQuerySchema,
  adminDoctorVerifySchema,
  adminUpdateSettingsSchema,
  adminUsersQuerySchema,
  adminUserStatusUpdateSchema,
} from '../validation/adminSchemas.js';

export const adminRouter = Router();

// Strictly enforce server-side authentication, verified account status, and ADMIN role on all /api/admin/* endpoints
adminRouter.use(requireAuth, requireVerifiedAccount, requireRole(Role.ADMIN));

adminRouter.get('/dashboard', async (req, res, next) => {
  try {
    const data = await getAdminDashboard(req.authUser!.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const query = adminUsersQuerySchema.parse(req.query);
    const data = await listAdminUsers(query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users/:id', async (req, res, next) => {
  try {
    const user = await getAdminUserById(String(req.params.id));
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/users/:id/status', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminUserStatusUpdateSchema.parse(req.body);
    const result = await updateAdminUserAccountStatus({
      adminUserId: req.authUser!.id,
      targetUserId: String(req.params.id),
      accountStatus: input.accountStatus,
      reason: input.reason,
      req,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/doctors', async (req, res, next) => {
  try {
    const query = adminDoctorsQuerySchema.parse(req.query);
    const data = await listAdminDoctors(query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/doctors/pending-verification', async (_req, res, next) => {
  try {
    const doctors = await getAdminPendingDoctors();
    res.status(200).json({ doctors });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/doctors/:id', async (req, res, next) => {
  try {
    const doctor = await getAdminDoctorById(String(req.params.id));
    res.status(200).json({ doctor });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/doctors/:id/documents/:docId', async (req, res, next) => {
  try {
    const document = await getAdminDoctorDocument({
      adminUserId: req.authUser!.id,
      doctorUserId: String(req.params.id),
      docId: String(req.params.docId),
      req,
    });
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/doctors/:id/verify', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminDoctorVerifySchema.parse(req.body ?? {});
    const result = await verifyDoctorByAdmin({
      adminUserId: req.authUser!.id,
      doctorUserId: String(req.params.id),
      notes: input.notes,
      req,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/doctors/:id/reject', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminDoctorReasonSchema.parse(req.body);
    const result = await rejectDoctorByAdmin({
      adminUserId: req.authUser!.id,
      doctorUserId: String(req.params.id),
      reason: input.reason,
      req,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/doctors/:id/request-information', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminDoctorReasonSchema.parse(req.body);
    const result = await requestDoctorInfoByAdmin({
      adminUserId: req.authUser!.id,
      doctorUserId: String(req.params.id),
      reason: input.reason,
      req,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/appointments', async (req, res, next) => {
  try {
    const query = adminAppointmentsQuerySchema.parse(req.query);
    const data = await listAdminAppointments(query);
    res.status(200).json({
      ...data,
      moduleStatus: 'PHASE_6_ACTIVE',
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/appointments/:id', async (req, res, next) => {
  try {
    const appointment = await getAdminAppointmentDetails(String(req.params.id));
    res.status(200).json({ appointment });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/analytics', async (_req, res, next) => {
  try {
    const analytics = await getAdminAnalytics();
    res.status(200).json({ analytics });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/records/overview', async (_req, res, next) => {
  try {
    const overview = await getAdminRecordsOverview();
    res.status(200).json({ overview });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const query = adminAuditLogsQuerySchema.parse(req.query);
    const data = await listAdminAuditLogs(query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await getAdminNotifications(req.authUser!.id);
    res.status(200).json({ notifications });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/notifications/read-all', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await markAllAdminNotificationsRead(req.authUser!.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/notifications/:id/read', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await markAdminNotificationRead(req.authUser!.id, String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/settings', async (req, res, next) => {
  try {
    const settings = await getAdminSettings(req.authUser!.id, req.authSession!.id);
    res.status(200).json({ settings });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/settings', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminUpdateSettingsSchema.parse(req.body);
    const result = await updateAdminSettings(
      req.authUser!.id,
      req.authSession!.id,
      input,
      req
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/change-password', requireCsrfToken, async (req, res, next) => {
  try {
    const input = adminChangePasswordSchema.parse(req.body);
    const result = await changeAdminPassword(req.authUser!.id, input, req, res);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/sessions/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await revokeOtherAdminSession(
      req.authUser!.id,
      String(req.params.id),
      req.authSession!.id,
      req
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
