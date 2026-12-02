import { ApiRequestError, setCsrfToken, type DoctorVerificationStatus } from './authApi';
import type { ActiveSessionInfo, NotificationType } from './patientApi';

export type DoctorAppointmentStatus =
  | 'UPCOMING'
  | 'PENDING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';
export type ConsultationStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'FOLLOW_UP_REQUIRED';

export interface DoctorProfileCompletion {
  percentage: number;
  completedCount: number;
  totalCount: number;
  completedItems: string[];
  missingItems: string[];
}

export interface DoctorProfileData {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'DOCTOR';
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: string;
  profilePhotoUrl: string;
  specialization: string;
  qualification: string;
  medicalRegistrationNumber: string;
  experience: number;
  clinicName: string;
  clinicAddress: string;
  biography: string;
  consultationInfo: string;
  verificationStatus: DoctorVerificationStatus;
  verificationMessage: string;
  verificationNotes: string | null;
  resubmittedAt: string | null;
  emailNotificationsEnabled: boolean;
  appointmentNotificationsEnabled: boolean;
  deletionRequestedAt: string | null;
  submittedAt: string;
  updatedAt: string;
  profileCompletion: DoctorProfileCompletion;
}

export interface DoctorVerificationDetails {
  verificationStatus: DoctorVerificationStatus;
  statusMessage: string;
  verificationNotes: string | null;
  submittedAt: string;
  resubmittedAt: string | null;
  credentials: {
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName: string;
  };
  canResubmit: boolean;
}

export interface DoctorAppointmentItem {
  id: string;
  patientId: string;
  patientName: string;
  specialization: string;
  clinicName?: string | null;
  clinicAddress?: string | null;
  timezone?: string;
  appointmentDate: string;
  startAt?: string;
  endAt?: string;
  durationMinutes?: number;
  timeLabel: string;
  mode: string;
  consultationType?: string;
  status: DoctorAppointmentStatus;
  notes: string | null;
  cancellationReason?: string | null;
  rejectionReason?: string | null;
  rescheduledCount?: number;
  createdAt?: string;
}

export interface DoctorAuthorizedPatient {
  patientId: string;
  fullName: string;
  gender: string | null;
  lastAppointmentDate: string;
  appointmentCount: number;
  hasSharedConsent?: boolean;
}

export interface DoctorConsultationNote {
  id: string;
  patientId: string;
  patientName: string;
  appointmentId: string | null;
  subjectiveNotes: string | null;
  assessment: string | null;
  followUpNotes: string | null;
  status: ConsultationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorNotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DoctorDashboardResponse {
  profile: DoctorProfileData;
  summary: {
    todayAppointmentsCount: number;
    upcomingAppointmentsCount: number;
    authorizedPatientCount: number;
    profileCompletionPercentage: number;
    unreadNotificationsCount: number;
  };
  upcomingAppointments: DoctorAppointmentItem[];
  notifications: DoctorNotificationItem[];
}

export interface DoctorSettingsResponse {
  account: {
    fullName: string;
    email: string;
    phone: string;
    role: 'DOCTOR';
    accountStatus: string;
    verificationStatus: DoctorVerificationStatus;
    deletionRequestedAt: string | null;
  };
  preferences: {
    emailNotificationsEnabled: boolean;
    appointmentNotificationsEnabled: boolean;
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

async function doctorFetch<T>(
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
      data.error?.message || 'Unable to process clinician request.',
      data.error?.code || 'REQUEST_FAILED',
      data.error?.details
    );
  }

  return data as T;
}

export const doctorApi = {
  getDashboard(): Promise<DoctorDashboardResponse> {
    return doctorFetch('/api/doctor/dashboard');
  },

  getProfile(): Promise<{ profile: DoctorProfileData }> {
    return doctorFetch('/api/doctor/profile');
  },

  updateProfile(payload: {
    fullName?: string;
    profilePhotoUrl?: string | null;
    specialization?: string;
    qualification?: string;
    medicalRegistrationNumber?: string;
    experience?: number;
    clinicName?: string | null;
    clinicAddress?: string | null;
    biography?: string | null;
    consultationInfo?: string | null;
  }): Promise<{ profile: DoctorProfileData; message: string }> {
    return doctorFetch('/api/doctor/profile', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  getVerificationStatus(): Promise<{ verification: DoctorVerificationDetails }> {
    return doctorFetch('/api/doctor/verification-status');
  },

  resubmitVerification(payload: {
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName?: string | null;
    additionalDetails: string;
  }): Promise<{ verification: DoctorVerificationDetails; message: string }> {
    return doctorFetch('/api/doctor/verification-status/resubmit', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },

  getAppointments(): Promise<{
    appointments: DoctorAppointmentItem[];
    moduleStatus: string;
    message: string;
  }> {
    return doctorFetch('/api/doctor/appointments');
  },

  getAvailability(): Promise<{
    slots: unknown[];
    moduleStatus: string;
    message: string;
  }> {
    return doctorFetch('/api/doctor/availability');
  },

  getPatients(): Promise<{
    patients: DoctorAuthorizedPatient[];
    moduleStatus: string;
    message: string;
  }> {
    return doctorFetch('/api/doctor/patients');
  },

  getConsultations(): Promise<{
    consultations: DoctorConsultationNote[];
    moduleStatus: string;
    message: string;
  }> {
    return doctorFetch('/api/doctor/consultations');
  },

  getNotifications(): Promise<{ notifications: DoctorNotificationItem[] }> {
    return doctorFetch('/api/doctor/notifications');
  },

  markNotificationRead(id: string): Promise<{ message: string }> {
    return doctorFetch('/api/doctor/notifications', {
      method: 'PUT',
      includeCsrf: true,
      body: { id },
    });
  },

  markAllNotificationsRead(): Promise<{ message: string }> {
    return doctorFetch('/api/doctor/notifications', {
      method: 'PUT',
      includeCsrf: true,
      body: { markAll: true },
    });
  },

  getSettings(): Promise<{ settings: DoctorSettingsResponse }> {
    return doctorFetch('/api/doctor/settings');
  },

  updateSettings(payload: {
    emailNotificationsEnabled?: boolean;
    appointmentNotificationsEnabled?: boolean;
  }): Promise<{ message: string }> {
    return doctorFetch('/api/doctor/settings', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  revokeSession(id: string): Promise<{ message: string }> {
    return doctorFetch(`/api/doctor/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string; csrfToken?: string }> {
    const res = await doctorFetch<{ message: string; csrfToken?: string }>(
      '/api/doctor/change-password',
      {
        method: 'POST',
        includeCsrf: true,
        body: payload,
      }
    );
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  requestAccountDeletion(payload: {
    currentPassword: string;
    reason?: string;
  }): Promise<{ deletionRequestedAt: string; message: string }> {
    return doctorFetch('/api/doctor/account-deletion-request', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },
};
