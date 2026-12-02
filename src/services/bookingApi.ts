import { ApiRequestError } from './authApi';

export type BookingAppointmentStatus =
  | 'PENDING'
  | 'UPCOMING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export type AvailabilityMode = 'Video & In-Person' | 'Video Only' | 'In-Person';
export type ConsultationType = 'Video Consultation' | 'In-Person';

export interface WeeklyAvailabilitySlot {
  id: string;
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  consultationMode: AvailabilityMode;
  isActive: boolean;
}

export interface AvailabilityOverride {
  id: string;
  date: string;
  isUnavailable: boolean;
  startTime: string | null;
  endTime: string | null;
  consultationMode: string | null;
  reason: string | null;
}

export interface DoctorAvailabilityConfig {
  settings: {
    slotDurationMinutes: number;
    bufferMinutes: number;
    timezone: string;
    requiresApproval: boolean;
  };
  weeklySlots: WeeklyAvailabilitySlot[];
  overrides: AvailabilityOverride[];
}

export interface PublicVerifiedDoctorSummary {
  doctorId: string;
  fullName: string;
  specialization: string;
  qualification: string;
  experience: number;
  clinicName: string | null;
  clinicAddress: string | null;
  biography: string | null;
  consultationInfo: string | null;
  profilePhotoUrl: string | null;
  slotDurationMinutes: number;
  bufferMinutes: number;
  timezone: string;
  requiresApproval: boolean;
  verifiedAt: string | null;
  supportedModes: AvailabilityMode[];
  availableDays: string[];
  hasConfiguredAvailability: boolean;
  hasSlotsToday: boolean;
  hasSlotsThisWeek: boolean;
  nextAvailableDate: string | null;
  nextAvailableTimeLabel: string | null;
  nextAvailableStartAt: string | null;
  weeklyAvailability: Array<{
    id: string;
    dayOfWeek: number;
    dayName: string;
    startTime: string;
    endTime: string;
    consultationMode: string;
  }>;
}

export interface PublicVerifiedDoctorDetail {
  doctorId: string;
  fullName: string;
  specialization: string;
  qualification: string;
  experience: number;
  clinicName: string | null;
  clinicAddress: string | null;
  biography: string | null;
  consultationInfo: string | null;
  profilePhotoUrl: string | null;
  verificationStatus: string;
  verifiedAt: string | null;
  slotDurationMinutes: number;
  bufferMinutes: number;
  timezone: string;
  requiresApproval: boolean;
  supportedModes: ConsultationType[];
  weeklyAvailability: Array<{
    id: string;
    dayOfWeek: number;
    dayName: string;
    startTime: string;
    endTime: string;
    consultationMode: string;
  }>;
  upcomingOverrides: Array<{
    date: string;
    isUnavailable: boolean;
    startTime: string | null;
    endTime: string | null;
    reason: string | null;
  }>;
}

export interface GeneratedTimeSlot {
  startTime: string;
  endTime: string;
  startAt: string;
  endAt: string;
  timeLabel: string;
  durationMinutes: number;
  consultationMode: string;
  allowedModes: ConsultationType[];
}

export interface DoctorSlotsResponse {
  doctorId: string;
  date: string;
  timezone: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  isUnavailable: boolean;
  unavailableReason: string | null;
  slots: GeneratedTimeSlot[];
}

export interface RescheduleHistoryEntry {
  fromStartAt: string;
  fromTimeLabel: string;
  toStartAt: string;
  toTimeLabel: string;
  reason: string;
  rescheduledAt: string;
  rescheduledByUserId: string;
}

export interface AppointmentDetail {
  id: string;
  patientId: string;
  patientName: string | null;
  doctorId: string | null;
  doctorName: string;
  specialization: string;
  clinicName: string | null;
  clinicAddress: string | null;
  timezone: string;
  appointmentDate: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  timeLabel: string;
  mode: string;
  consultationType: string;
  status: BookingAppointmentStatus;
  notes: string | null;
  cancelledAt: string | null;
  cancelledByUserId: string | null;
  cancellationReason: string | null;
  rejectionReason: string | null;
  rescheduledFromId: string | null;
  rescheduledCount: number;
  rescheduleHistory: RescheduleHistoryEntry[] | null;
  createdAt: string;
  updatedAt: string;
}

function readCsrfCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)medismart_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function bookingFetch<T>(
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
      data.error?.message || 'Unable to process booking request.',
      data.error?.code || 'REQUEST_FAILED',
      data.error?.details
    );
  }

  return data as T;
}

export const bookingApi = {
  listDoctors(params: {
    q?: string;
    specialization?: string;
    minExperience?: number;
    mode?: string;
    availability?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{
    doctors: PublicVerifiedDoctorSummary[];
    specializations: string[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.specialization && params.specialization !== 'ALL') {
      qs.set('specialization', params.specialization);
    }
    if (params.minExperience && params.minExperience > 0) {
      qs.set('minExperience', String(params.minExperience));
    }
    if (params.mode && params.mode !== 'ALL') qs.set('mode', params.mode);
    if (params.availability && params.availability !== 'ALL') {
      qs.set('availability', params.availability);
    }
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return bookingFetch(`/api/doctors?${qs.toString()}`);
  },

  getDoctorProfile(doctorId: string): Promise<{ doctor: PublicVerifiedDoctorDetail }> {
    return bookingFetch(`/api/doctors/${encodeURIComponent(doctorId)}`);
  },

  getDoctorSlots(
    doctorId: string,
    date: string,
    consultationType?: ConsultationType
  ): Promise<DoctorSlotsResponse> {
    const qs = new URLSearchParams({ date });
    if (consultationType) qs.set('consultationType', consultationType);
    return bookingFetch(`/api/doctors/${encodeURIComponent(doctorId)}/slots?${qs.toString()}`);
  },

  createAppointment(payload: {
    doctorId: string;
    date: string;
    startTime: string;
    consultationType: ConsultationType;
    notes?: string;
  }): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch('/api/appointments', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },

  cancelPatientAppointment(
    id: string,
    payload: { reason: string; confirmed: true }
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/patient/appointments/${encodeURIComponent(id)}/cancel`, {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  reschedulePatientAppointment(
    id: string,
    payload: {
      date: string;
      startTime: string;
      consultationType?: ConsultationType;
      reason?: string;
    }
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/patient/appointments/${encodeURIComponent(id)}/reschedule`, {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  getDoctorAvailability(): Promise<DoctorAvailabilityConfig & { moduleStatus: string }> {
    return bookingFetch('/api/doctor/availability');
  },

  replaceDoctorAvailability(payload: {
    slotDurationMinutes?: number;
    bufferMinutes?: number;
    timezone?: string;
    requiresApproval?: boolean;
    slots: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      consultationMode: AvailabilityMode;
      isActive: boolean;
    }>;
  }): Promise<DoctorAvailabilityConfig & { message: string }> {
    return bookingFetch('/api/doctor/availability', {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  upsertDoctorAvailabilityOverride(payload: {
    date: string;
    isUnavailable: boolean;
    startTime?: string | null;
    endTime?: string | null;
    consultationMode?: AvailabilityMode | null;
    reason?: string | null;
  }): Promise<DoctorAvailabilityConfig & { message: string }> {
    return bookingFetch('/api/doctor/availability/overrides', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },

  deleteDoctorAvailabilityOverride(
    overrideId: string
  ): Promise<DoctorAvailabilityConfig & { message: string }> {
    return bookingFetch(
      `/api/doctor/availability/overrides/${encodeURIComponent(overrideId)}`,
      {
        method: 'DELETE',
        includeCsrf: true,
      }
    );
  },

  confirmDoctorAppointment(
    id: string
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/doctor/appointments/${encodeURIComponent(id)}/confirm`, {
      method: 'PUT',
      includeCsrf: true,
    });
  },

  rejectDoctorAppointment(
    id: string,
    reason: string
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/doctor/appointments/${encodeURIComponent(id)}/reject`, {
      method: 'PUT',
      includeCsrf: true,
      body: { reason },
    });
  },

  cancelDoctorAppointment(
    id: string,
    reason: string
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/doctor/appointments/${encodeURIComponent(id)}/cancel`, {
      method: 'PUT',
      includeCsrf: true,
      body: { reason },
    });
  },

  completeDoctorAppointment(
    id: string
  ): Promise<{ appointment: AppointmentDetail; message: string }> {
    return bookingFetch(`/api/doctor/appointments/${encodeURIComponent(id)}/complete`, {
      method: 'PUT',
      includeCsrf: true,
    });
  },

  getAdminAppointmentById(id: string): Promise<{ appointment: AppointmentDetail }> {
    return bookingFetch(`/api/admin/appointments/${encodeURIComponent(id)}`);
  },
};
