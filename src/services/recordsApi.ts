import {
  apiRequest,
  formatHttpFallbackMessage,
  getCsrfToken,
  resolveApiUrl,
} from './apiClient';
import { getSupabaseAccessToken } from '../lib/supabase';
import { ApiRequestError } from './authApi';
import type { MedicalRecordCategory } from './patientApi';

export const RECORD_CATEGORY_META: Record<
  MedicalRecordCategory,
  { label: string; shortLabel: string }
> = {
  LABORATORY: { label: 'Laboratory Reports', shortLabel: 'Laboratory' },
  PRESCRIPTION: { label: 'Prescriptions', shortLabel: 'Prescription' },
  IMAGING: { label: 'Medical Imaging', shortLabel: 'Imaging' },
  CONSULTATION: { label: 'Consultation Documents', shortLabel: 'Consultation' },
  VACCINATION: { label: 'Vaccination Records', shortLabel: 'Vaccination' },
  DISCHARGE_SUMMARY: { label: 'Discharge Summaries', shortLabel: 'Discharge' },
  GENERAL: { label: 'Other Documents', shortLabel: 'Other' },
};

export interface MedicalRecordItem {
  id: string;
  patientId: string;
  uploadedByUserId: string | null;
  uploadedByName: string;
  uploadedByRole: string;
  title: string;
  category: MedicalRecordCategory;
  fileType: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  description: string | null;
  summary: string | null;
  doctorId: string | null;
  doctorName: string | null;
  doctorSpecialization: string | null;
  appointmentId: string | null;
  appointmentDate: string | null;
  appointmentTimeLabel: string | null;
  accessStatus: string;
  sharedWithCount: number;
  canPatientDelete: boolean;
  uploadedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalRecordsStats {
  totalRecords: number;
  totalBytes: number;
  sharedRecordsCount: number;
  activeDoctorGrantsCount: number;
  categoriesBreakdown: Record<string, number>;
}

export interface AssociatedDoctorOption {
  doctorId: string;
  fullName: string;
  specialization: string;
}

export interface AssociatedAppointmentOption {
  id: string;
  doctorId: string | null;
  doctorName: string;
  specialization: string;
  appointmentDate: string;
  timeLabel: string;
  status: string;
}

export interface RecordPermissionItem {
  id: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialization: string;
  clinicName: string | null;
  recordId: string | null;
  recordTitle: string;
  recordCategory: MedicalRecordCategory | null;
  appointmentId: string | null;
  scope: 'READ' | 'READ_AND_UPLOAD';
  isActive: boolean;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  notes: string | null;
}

export interface DoctorPatientRecordsResponse {
  patient: { id: string; fullName: string };
  records: MedicalRecordItem[];
  authorizationSummary: {
    totalPatientRecordsCount: number;
    authorizedCount: number;
    restrictedCount: number;
    hasAllRecordsConsent: boolean;
    canUploadConsultationDocuments: boolean;
  };
  appointments: Array<{
    id: string;
    status: string;
    appointmentDate: string;
    timeLabel: string;
  }>;
}

export interface AdminRecordsOverview {
  privacyNotice: string;
  totals: {
    activeRecordsCount: number;
    deletedRecordsCount: number;
    totalStorageBytes: number;
    activeSharingPermissionsCount: number;
    auditedRecordEventsCount: number;
  };
  categoryDistribution: Array<{ category: MedicalRecordCategory; count: number }>;
  fileTypeDistribution: Array<{ fileType: string; count: number }>;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function recordsJsonFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    fallbackErrorMessage: 'Unable to process medical record request.',
  });
}

async function uploadWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  const accessToken = await getSupabaseAccessToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl(url), true);
    xhr.withCredentials = true;

    const csrf = getCsrfToken();
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }
    if (accessToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        const errObj =
          (data.error as {
            message?: string;
            code?: string;
            details?: Record<string, string[]>;
          }) ?? {};
        const fallback = formatHttpFallbackMessage(
          xhr.status || 500,
          'Document upload failed.'
        );
        reject(
          new ApiRequestError(
            xhr.status || 500,
            errObj.message || fallback,
            errObj.code || 'UPLOAD_FAILED',
            errObj.details
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiRequestError(
          0,
          'Unable to connect to the server while uploading document.',
          'NETWORK_ERROR'
        )
      );
    };

    xhr.send(formData);
  });
}

export async function fetchAuthorizedRecordBlob(
  downloadUrl: string,
  disposition: 'inline' | 'attachment'
): Promise<{ blob: Blob; filename: string }> {
  const separator = downloadUrl.includes('?') ? '&' : '?';
  const target = resolveApiUrl(`${downloadUrl}${separator}disposition=${disposition}`);

  let response: Response;
  try {
    const accessToken = await getSupabaseAccessToken();
    response = await fetch(target, {
      method: 'GET',
      credentials: 'include',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      'Unable to connect to the server while retrieving the document.',
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json') ? await response.json() : {};
    throw new ApiRequestError(
      response.status,
      data.error?.message ||
        formatHttpFallbackMessage(response.status, 'Unable to access document file.'),
      data.error?.code || 'DOCUMENT_ACCESS_DENIED'
    );
  }

  const blob = await response.blob();
  const cd = response.headers.get('content-disposition') ?? '';
  const match = cd.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || 'medical-document';
  return { blob, filename };
}

export const recordsApi = {
  listPatientRecords(params: {
    q?: string;
    category?: string;
    doctorId?: string;
    appointmentId?: string;
    fromDate?: string;
    toDate?: string;
    sortBy?: 'newest' | 'oldest' | 'name';
    page?: number;
    limit?: number;
  } = {}): Promise<{
    records: MedicalRecordItem[];
    stats: MedicalRecordsStats;
    associatedDoctors: AssociatedDoctorOption[];
    associatedAppointments: AssociatedAppointmentOption[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
    moduleStatus: string;
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params.doctorId) qs.set('doctorId', params.doctorId);
    if (params.appointmentId) qs.set('appointmentId', params.appointmentId);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return recordsJsonFetch(`/api/patient/records?${qs.toString()}`);
  },

  uploadPatientRecord(
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<{ record: MedicalRecordItem; message: string }> {
    return uploadWithProgress('/api/patient/records/upload', formData, onProgress);
  },

  getPatientRecordById(id: string): Promise<{ record: MedicalRecordItem }> {
    return recordsJsonFetch(`/api/patient/records/${encodeURIComponent(id)}`);
  },

  updatePatientRecordMetadata(
    id: string,
    payload: {
      title?: string;
      category?: MedicalRecordCategory;
      description?: string | null;
      doctorId?: string | null;
      appointmentId?: string | null;
    }
  ): Promise<{ record: MedicalRecordItem; message: string }> {
    return recordsJsonFetch(`/api/patient/records/${encodeURIComponent(id)}`, {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  deletePatientRecord(id: string): Promise<{ deletedRecordId: string; message: string }> {
    return recordsJsonFetch(`/api/patient/records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  listPatientPermissions(): Promise<{
    permissions: RecordPermissionItem[];
    eligibleDoctors: Array<{
      doctorId: string;
      fullName: string;
      specialization: string;
      clinicName: string | null;
    }>;
  }> {
    return recordsJsonFetch('/api/patient/record-permissions');
  },

  grantPatientPermission(payload: {
    doctorId: string;
    recordId?: string | null;
    appointmentId?: string | null;
    scope: 'READ' | 'READ_AND_UPLOAD';
    expiresAt?: string | null;
    notes?: string | null;
  }): Promise<{ permission: RecordPermissionItem; message: string }> {
    return recordsJsonFetch('/api/patient/record-permissions', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },

  updatePatientPermission(
    id: string,
    payload: {
      scope?: 'READ' | 'READ_AND_UPLOAD';
      isActive?: boolean;
      expiresAt?: string | null;
      notes?: string | null;
    }
  ): Promise<{ permission: RecordPermissionItem; message: string }> {
    return recordsJsonFetch(`/api/patient/record-permissions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      includeCsrf: true,
      body: payload,
    });
  },

  revokePatientPermission(
    id: string
  ): Promise<{ revokedPermissionId: string; message: string }> {
    return recordsJsonFetch(`/api/patient/record-permissions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  listDoctorPatientRecords(patientId: string): Promise<DoctorPatientRecordsResponse> {
    return recordsJsonFetch(
      `/api/doctor/patients/${encodeURIComponent(patientId)}/records`
    );
  },

  uploadDoctorPatientRecord(
    patientId: string,
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<{ record: MedicalRecordItem; message: string }> {
    return uploadWithProgress(
      `/api/doctor/patients/${encodeURIComponent(patientId)}/records/upload`,
      formData,
      onProgress
    );
  },

  getAdminRecordsOverview(): Promise<{ overview: AdminRecordsOverview }> {
    return recordsJsonFetch('/api/admin/records/overview');
  },
};
