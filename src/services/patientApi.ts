import { apiRequest } from './apiClient';
import { setCsrfToken } from './authApi';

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
export type NotificationType =
  | 'APPOINTMENT'
  | 'MEDICATION'
  | 'REPORT'
  | 'ACCOUNT'
  | 'VERIFICATION'
  | 'GENERAL';

export interface NotificationPreferences {
  appointmentNotifications: boolean;
  medicationReminders: boolean;
  reportNotifications: boolean;
  accountNotifications: boolean;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  reminderLeadMinutes: number;
  timezone: string;
}

export interface ReminderHistoryEntry {
  id: string;
  reminderId: string;
  title: string;
  medicineName: string | null;
  dosage: string | null;
  scheduledTime: string;
  scheduledFor: string;
  status: string;
  notes: string | null;
  triggeredAt: string;
}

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
  isMedication?: boolean;
  medicineName?: string | null;
  dosage?: string | null;
  frequency?: string;
  startDate?: string | null;
  endDate?: string | null;
  timezone?: string;
  lastTriggeredAt?: string | null;
  historyCount?: number;
  status: ReminderStatus;
  createdAt: string;
  isSamplePreview?: boolean;
}

export interface PatientNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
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

function patientFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    fallbackErrorMessage: 'Unable to load patient data.',
  });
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
    isMedication?: boolean;
    medicineName?: string;
    dosage?: string;
    frequency?: 'ONCE' | 'DAILY' | 'TWICE_DAILY' | 'WEEKLY';
    startDate?: string;
    endDate?: string;
    timezone?: string;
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
      isMedication?: boolean;
      medicineName?: string | null;
      dosage?: string | null;
      frequency?: 'ONCE' | 'DAILY' | 'TWICE_DAILY' | 'WEEKLY';
      startDate?: string | null;
      endDate?: string | null;
      timezone?: string;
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

  getReminderHistory(reminderId?: string): Promise<{ history: ReminderHistoryEntry[] }> {
    const query = reminderId ? `?reminderId=${encodeURIComponent(reminderId)}` : '';
    return patientFetch(`/api/patient/reminders/history${query}`);
  },

  logReminderStatus(
    id: string,
    payload: { status: 'TAKEN' | 'SKIPPED'; scheduledFor?: string; notes?: string }
  ): Promise<{ entry: ReminderHistoryEntry; message: string }> {
    return patientFetch(`/api/patient/reminders/${encodeURIComponent(id)}/log`, {
      method: 'POST',
      includeCsrf: true,
      body: payload,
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

  deleteNotification(id: string): Promise<{ message: string }> {
    return patientFetch(`/api/patient/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  getNotificationPreferences(): Promise<{ preferences: NotificationPreferences }> {
    return patientFetch('/api/patient/notifications/preferences');
  },

  updateNotificationPreferences(
    payload: Partial<NotificationPreferences>
  ): Promise<{ preferences: NotificationPreferences; message: string }> {
    return patientFetch('/api/patient/notifications/preferences', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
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
