import { ApiRequestError, setCsrfToken } from './authApi';

export type AppointmentStatus =
  | 'PENDING'
  | 'UPCOMING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';
export type MedicalRecordCategory =
  | 'LABORATORY'
  | 'PRESCRIPTION'
  | 'IMAGING'
  | 'CONSULTATION'
  | 'VACCINATION'
  | 'DISCHARGE_SUMMARY'
  | 'GENERAL';
export type ReminderStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED';
export type NotificationType = 'APPOINTMENT' | 'ACCOUNT' | 'VERIFICATION' | 'GENERAL';

export interface PatientProfileData {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'PATIENT';
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emailNotificationsEnabled: boolean;
  appointmentNotificationsEnabled: boolean;
  deletionRequestedAt: string | null;
  profileCompletion: {
    percentage: number;
    completedFields: number;
    totalFields: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PatientAppointment {
  id: string;
  doctorId?: string | null;
  doctorName: string;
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
  status: AppointmentStatus;
  notes: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  rejectionReason?: string | null;
  rescheduledCount?: number;
  createdAt?: string;
  isSamplePreview?: boolean;
}

export interface PatientMedicalRecord {
  id: string;
  title: string;
  category: MedicalRecordCategory;
  fileType: string;
  uploadedAt: string;
  summary: string | null;
}

export interface PatientReminder {
  id: string;
  title: string;
  notes: string | null;
  scheduledDate: string;
  scheduledTime: string;
  status: ReminderStatus;
  createdAt: string;
  isSamplePreview?: boolean;
}

export interface PatientNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface PatientDashboardResponse {
  profile: PatientProfileData;
  summary: {
    upcomingAppointmentsCount: number;
    medicalRecordsCount: number;
    activeRemindersCount: number;
    profileCompletionPercentage: number;
    unreadNotificationsCount: number;
  };
  upcomingAppointments: PatientAppointment[];
  recentRecords: PatientMedicalRecord[];
  upcomingReminders: PatientReminder[];
  notifications: PatientNotification[];
}

export interface ActiveSessionInfo {
  id: string;
  isCurrent: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('medismart_csrf='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

async function patientFetch<T>(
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
  const data = contentType.includes('application/json')
    ? await response.json()
    : {};

  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      data.error?.message || 'Unable to load patient data.',
      data.error?.code || 'REQUEST_FAILED',
      data.error?.details
    );
  }

  return data as T;
}

export const patientApi = {
  getDashboard(): Promise<PatientDashboardResponse> {
    return patientFetch<PatientDashboardResponse>('/api/patient/dashboard');
  },

  getProfile(): Promise<{ profile: PatientProfileData }> {
    return patientFetch<{ profile: PatientProfileData }>('/api/patient/profile');
  },

  updateProfile(payload: {
    fullName?: string;
    dateOfBirth?: string | null;
    gender?: string | null;
    address?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    emailNotificationsEnabled?: boolean;
    appointmentNotificationsEnabled?: boolean;
  }): Promise<{ profile: PatientProfileData; message: string }> {
    return patientFetch<{ profile: PatientProfileData; message: string }>('/api/patient/profile', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  getAppointments(): Promise<{
    appointments: PatientAppointment[];
    moduleStatus: string;
    message: string;
  }> {
    return patientFetch('/api/patient/appointments');
  },

  getRecords(): Promise<{
    records: PatientMedicalRecord[];
    moduleStatus: string;
    message: string;
  }> {
    return patientFetch('/api/patient/records');
  },

  getReminders(): Promise<{ reminders: PatientReminder[] }> {
    return patientFetch('/api/patient/reminders');
  },

  createReminder(payload: {
    title: string;
    notes?: string;
    scheduledDate: string;
    scheduledTime: string;
  }): Promise<{ reminder: PatientReminder; message: string }> {
    return patientFetch('/api/patient/reminders', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },

  updateReminder(
    id: string,
    payload: {
      title?: string;
      notes?: string | null;
      scheduledDate?: string;
      scheduledTime?: string;
      status?: ReminderStatus;
    }
  ): Promise<{ reminder: PatientReminder; message: string }> {
    return patientFetch(`/api/patient/reminders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      includeCsrf: true,
      body: payload,
    });
  },

  deleteReminder(id: string): Promise<{ message: string }> {
    return patientFetch(`/api/patient/reminders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  getNotifications(): Promise<{ notifications: PatientNotification[] }> {
    return patientFetch('/api/patient/notifications');
  },

  markNotificationRead(id: string): Promise<{ message: string }> {
    return patientFetch(`/api/patient/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      includeCsrf: true,
    });
  },

  markAllNotificationsRead(): Promise<{ message: string }> {
    return patientFetch('/api/patient/notifications/read-all', {
      method: 'POST',
      includeCsrf: true,
    });
  },

  getSessions(): Promise<{ sessions: ActiveSessionInfo[] }> {
    return patientFetch('/api/patient/sessions');
  },

  revokeSession(id: string): Promise<{ message: string }> {
    return patientFetch(`/api/patient/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string; csrfToken?: string }> {
    const res = await patientFetch<{ message: string; csrfToken?: string }>(
      '/api/patient/change-password',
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
    return patientFetch('/api/patient/account-deletion-request', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },
};
