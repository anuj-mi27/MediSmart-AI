import {
  ApiRequestError,
  setCsrfToken,
  type AccountStatus,
  type DoctorVerificationStatus,
  type UserRole,
} from './authApi';
import type { ActiveSessionInfo, AppointmentStatus, NotificationType } from './patientApi';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminDashboardStats {
  totalUsers: number;
  totalPatients: number;
  totalDoctors: number;
  verifiedDoctors: number;
  pendingDoctorVerifications: number;
  totalAppointments: number;
  unreadNotificationsCount: number;
}

export interface AdminPendingDoctorSummary {
  doctorUserId: string;
  fullName: string;
  email: string;
  specialization: string;
  qualification: string;
  medicalRegistrationNumber: string;
  verificationStatus: DoctorVerificationStatus;
  submittedAt: string;
  resubmittedAt: string | null;
}

export interface AdminDashboardResponse {
  stats: AdminDashboardStats;
  pendingVerificationQueue: AdminPendingDoctorSummary[];
  recentActivity: Array<{
    id: string;
    action: string;
    eventType: string;
    actorName: string;
    actorRole: UserRole | null;
    targetName: string | null;
    timestamp: string;
  }>;
}

export interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: AccountStatus;
  suspendedReason: string | null;
  doctorVerificationStatus: DoctorVerificationStatus | null;
  specialization: string | null;
  createdAt: string;
}

export interface AdminUserDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: AccountStatus;
  suspendedReason: string | null;
  suspendedAt: string | null;
  createdAt: string;
  updatedAt: string;
  patientProfile: {
    dateOfBirth: string | null;
    gender: string | null;
    address: string | null;
    deletionRequestedAt: string | null;
  } | null;
  doctorProfile: {
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName: string | null;
    verificationStatus: DoctorVerificationStatus;
    verificationNotes: string | null;
    documentsCount: number;
  } | null;
  counts: {
    patientAppointments: number;
    doctorAppointments: number;
    reminders: number;
    medicalRecords: number;
  };
}

export interface AdminDoctorRow {
  userId: string;
  doctorProfileId: string;
  fullName: string;
  email: string;
  phone: string;
  specialization: string;
  qualification: string;
  medicalRegistrationNumber: string;
  experience: number;
  clinicName: string | null;
  verificationStatus: DoctorVerificationStatus;
  verificationNotes: string | null;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  documentsCount: number;
  submittedAt: string;
  resubmittedAt: string | null;
}

export interface AdminDoctorDocumentItem {
  id: string;
  title: string;
  documentType: string;
  referenceCode: string;
  submittedAt: string;
}

export interface AdminDoctorDetail {
  userId: string;
  doctorProfileId: string;
  fullName: string;
  email: string;
  phone: string;
  accountStatus: AccountStatus;
  suspendedReason: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  specialization: string;
  qualification: string;
  medicalRegistrationNumber: string;
  experience: number;
  clinicName: string | null;
  clinicAddress: string | null;
  biography: string | null;
  consultationInfo: string | null;
  profilePhotoUrl: string | null;
  verificationStatus: DoctorVerificationStatus;
  verificationNotes: string | null;
  resubmissionNotes: string | null;
  reviewedByAdminName: string | null;
  verifiedAt: string | null;
  rejectedAt: string | null;
  resubmittedAt: string | null;
  submittedAt: string;
  documents: AdminDoctorDocumentItem[];
}

export interface AdminAppointmentRow {
  id: string;
  patientId?: string;
  patientName: string;
  doctorId?: string | null;
  doctorName: string;
  specialization: string;
  clinicName?: string | null;
  appointmentDate: string;
  startAt?: string;
  endAt?: string;
  durationMinutes?: number;
  timeLabel: string;
  mode: string;
  consultationType?: string;
  status: AppointmentStatus;
  rescheduledCount?: number;
  createdAt: string;
}

export interface AdminAnalyticsResponse {
  totals: {
    totalUsers: number;
    totalPatients: number;
    totalDoctors: number;
    totalAdmins: number;
    verifiedDoctors: number;
    pendingVerifications: number;
    totalAppointments: number;
  };
  userRoleDistribution: Array<{ label: string; count: number }>;
  doctorVerificationDistribution: Array<{ label: string; count: number }>;
  appointmentDistribution: Array<{ label: string; count: number }>;
  registrationTrends: Array<{ date: string; patients: number; doctors: number }>;
  appointmentTrends: Array<{ date: string; count: number }>;
}

export interface AdminAuditLogRow {
  id: string;
  action: string;
  eventType: string;
  actor: { id: string | null; fullName: string; role: UserRole | null };
  target: { id: string; fullName: string; role: UserRole } | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

export interface AdminNotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedUserId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AdminSettingsData {
  account: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    role: 'ADMIN';
    accountStatus: AccountStatus;
    department: string;
    createdAt: string;
  };
  preferences: {
    emailNotificationsEnabled: boolean;
    securityAlertsEnabled: boolean;
    compactTables: boolean;
  };
  sessions: ActiveSessionInfo[];
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('medismart_csrf='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

async function adminFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.includeCsrf) {
    const csrf = readCsrfCookie();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : {};

  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      data.error?.message || 'Unable to process administrator request.',
      data.error?.code || 'REQUEST_FAILED',
      data.error?.details
    );
  }

  return data as T;
}

export const adminApi = {
  getDashboard(): Promise<AdminDashboardResponse> {
    return adminFetch('/api/admin/dashboard');
  },

  getUsers(params: {
    q?: string;
    filter?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }): Promise<{ users: AdminUserRow[]; pagination: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.filter) qs.set('filter', params.filter);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return adminFetch(`/api/admin/users?${qs.toString()}`);
  },

  getUserById(id: string): Promise<{ user: AdminUserDetail }> {
    return adminFetch(`/api/admin/users/${encodeURIComponent(id)}`);
  },

  updateUserStatus(
    id: string,
    payload: { accountStatus: 'ACTIVE' | 'SUSPENDED'; reason?: string }
  ): Promise<{ user: AdminUserRow; message: string }> {
    return adminFetch(`/api/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  getDoctors(params: {
    q?: string;
    verificationStatus?: string;
    accountStatus?: string;
    page?: number;
    limit?: number;
  }): Promise<{ doctors: AdminDoctorRow[]; pagination: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.verificationStatus) qs.set('verificationStatus', params.verificationStatus);
    if (params.accountStatus) qs.set('accountStatus', params.accountStatus);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return adminFetch(`/api/admin/doctors?${qs.toString()}`);
  },

  getPendingVerificationDoctors(): Promise<{ doctors: AdminDoctorDetail[] }> {
    return adminFetch('/api/admin/doctors/pending-verification');
  },

  getDoctorById(id: string): Promise<{ doctor: AdminDoctorDetail }> {
    return adminFetch(`/api/admin/doctors/${encodeURIComponent(id)}`);
  },

  getDoctorDocument(
    doctorUserId: string,
    docId: string
  ): Promise<{
    document: AdminDoctorDocumentItem & {
      clinicianName: string;
      medicalRegistrationNumber: string;
      qualification: string;
      specialization: string;
      securityNotice: string;
    };
  }> {
    return adminFetch(
      `/api/admin/doctors/${encodeURIComponent(doctorUserId)}/documents/${encodeURIComponent(docId)}`
    );
  },

  verifyDoctor(
    id: string,
    notes?: string
  ): Promise<{ doctor: AdminDoctorDetail; message: string }> {
    return adminFetch(`/api/admin/doctors/${encodeURIComponent(id)}/verify`, {
      method: 'PUT',
      includeCsrf: true,
      body: notes ? { notes } : {},
    });
  },

  rejectDoctor(
    id: string,
    reason: string
  ): Promise<{ doctor: AdminDoctorDetail; message: string }> {
    return adminFetch(`/api/admin/doctors/${encodeURIComponent(id)}/reject`, {
      method: 'PUT',
      includeCsrf: true,
      body: { reason },
    });
  },

  requestDoctorInformation(
    id: string,
    reason: string
  ): Promise<{ doctor: AdminDoctorDetail; message: string }> {
    return adminFetch(`/api/admin/doctors/${encodeURIComponent(id)}/request-information`, {
      method: 'PUT',
      includeCsrf: true,
      body: { reason },
    });
  },

  getAppointments(params: {
    q?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    appointments: AdminAppointmentRow[];
    pagination: PaginationMeta;
    moduleStatus: string;
    message?: string;
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return adminFetch(`/api/admin/appointments?${qs.toString()}`);
  },

  getAnalytics(): Promise<{ analytics: AdminAnalyticsResponse }> {
    return adminFetch('/api/admin/analytics');
  },

  getAuditLogs(params: {
    q?: string;
    eventType?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  }): Promise<{ logs: AdminAuditLogRow[]; pagination: PaginationMeta }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.eventType) qs.set('eventType', params.eventType);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return adminFetch(`/api/admin/audit-logs?${qs.toString()}`);
  },

  getNotifications(): Promise<{ notifications: AdminNotificationItem[] }> {
    return adminFetch('/api/admin/notifications');
  },

  markNotificationRead(id: string): Promise<{ message: string }> {
    return adminFetch(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PUT',
      includeCsrf: true,
    });
  },

  markAllNotificationsRead(): Promise<{ message: string }> {
    return adminFetch('/api/admin/notifications/read-all', {
      method: 'PUT',
      includeCsrf: true,
    });
  },

  getSettings(): Promise<{ settings: AdminSettingsData }> {
    return adminFetch('/api/admin/settings');
  },

  updateSettings(payload: {
    fullName?: string;
    department?: string;
    emailNotificationsEnabled?: boolean;
    securityAlertsEnabled?: boolean;
    compactTables?: boolean;
  }): Promise<{ settings: AdminSettingsData; message: string }> {
    return adminFetch('/api/admin/settings', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string; csrfToken?: string }> {
    const res = await adminFetch<{ message: string; csrfToken?: string }>(
      '/api/admin/change-password',
      {
        method: 'POST',
        includeCsrf: true,
        body: payload,
      }
    );
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  revokeSession(id: string): Promise<{ message: string }> {
    return adminFetch(`/api/admin/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },
};
