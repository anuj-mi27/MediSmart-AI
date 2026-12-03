import { getSupabaseAccessToken } from '../lib/supabase';
import {
  apiRequest,
  ApiRequestError,
  formatHttpFallbackMessage,
  getCsrfToken,
  resolveApiUrl,
} from './apiClient';

export type ReportCategory =
  | 'CBC'
  | 'LIPID_PROFILE'
  | 'THYROID_PROFILE'
  | 'BLOOD_GLUCOSE'
  | 'HBA1C'
  | 'LFT'
  | 'KFT'
  | 'VITAMIN_B12'
  | 'VITAMIN_D'
  | 'GENERAL';

export type ReportProcessingStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'NEEDS_CONFIRMATION'
  | 'COMPLETED'
  | 'FAILED';

export type ReportResultStatus = 'NORMAL' | 'HIGH' | 'LOW' | 'BORDERLINE' | 'UNKNOWN';

export interface MedicalReportResultDto {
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
}

export interface ReportAnalysisDto {
  provider: string;
  model: string;
  overallSummaryEnglish: string;
  overallSummaryHindi: string;
  normalCount: number;
  abnormalCount: number;
  questionsForDoctor: string[];
  disclaimer: string;
  createdAt: string;
}

export interface ReportPermissionDto {
  id: string;
  doctorId: string;
  doctorName: string;
  doctorCode: string | null;
  specialization: string;
  isActive: boolean;
  grantedAt: string;
  notes: string | null;
}

export interface MedicalReportDto {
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
  createdAt: string;
  updatedAt: string;
  results: MedicalReportResultDto[];
  analysis: ReportAnalysisDto | null;
  permissions: ReportPermissionDto[];
  // Present on Doctor shared report responses
  patientName?: string;
  patientCode?: string | null;
  sharedAt?: string;
  shareNotes?: string | null;
}

export interface PatientReportsListResponse {
  reports: MedicalReportDto[];
  summary: {
    totalReports: number;
    completedReports: number;
    needsConfirmationCount: number;
    normalCount: number;
    highCount: number;
    lowCount: number;
    latestAnalysis: {
      reportId: string;
      title: string;
      createdAt: string;
      overallSummaryEnglish: string;
      overallSummaryHindi: string;
    } | null;
  };
}

export const REPORT_CATEGORY_OPTIONS: Array<{ value: ReportCategory; label: string }> = [
  { value: 'CBC', label: 'Complete Blood Count (CBC)' },
  { value: 'LIPID_PROFILE', label: 'Lipid Profile' },
  { value: 'THYROID_PROFILE', label: 'Thyroid Profile (TSH / T3 / T4)' },
  { value: 'BLOOD_GLUCOSE', label: 'Blood Glucose (FBS / RBS / PPBS)' },
  { value: 'HBA1C', label: 'HbA1c (Glycated Hemoglobin)' },
  { value: 'LFT', label: 'Liver Function Test (LFT)' },
  { value: 'KFT', label: 'Kidney Function Test (KFT)' },
  { value: 'VITAMIN_B12', label: 'Vitamin B12' },
  { value: 'VITAMIN_D', label: 'Vitamin D' },
  { value: 'GENERAL', label: 'General Laboratory Report' },
];

export const reportAnalyzerApi = {
  listPatientReports(): Promise<PatientReportsListResponse> {
    return apiRequest<PatientReportsListResponse>('/api/reports');
  },

  getPatientReport(reportId: string): Promise<{ report: MedicalReportDto }> {
    return apiRequest<{ report: MedicalReportDto }>(`/api/reports/${reportId}`);
  },

  async uploadReport(params: {
    file: File;
    title: string;
    reportType: ReportCategory;
  }): Promise<{ report: MedicalReportDto; message: string }> {
    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('title', params.title);
    formData.append('reportType', params.reportType);

    const headers: Record<string, string> = {};
    const csrf = getCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
    const accessToken = await getSupabaseAccessToken();
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

    let response: Response;
    try {
      response = await fetch(resolveApiUrl('/api/reports/upload'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: formData,
      });
    } catch {
      throw new ApiRequestError(
        0,
        'Unable to connect to the server while uploading the report.',
        'NETWORK_ERROR'
      );
    }

    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json') ? await response.json() : {};
    if (!response.ok) {
      throw new ApiRequestError(
        response.status,
        data?.error?.message || formatHttpFallbackMessage(response.status, 'Report upload failed.'),
        data?.error?.code || 'UPLOAD_FAILED',
        data?.error?.details
      );
    }
    return data as { report: MedicalReportDto; message: string };
  },

  confirmReportResults(
    reportId: string,
    results: Array<{
      testName: string;
      measuredValue: string;
      unit?: string;
      referenceRange?: string;
    }>
  ): Promise<{ report: MedicalReportDto; message: string }> {
    return apiRequest<{ report: MedicalReportDto; message: string }>(
      `/api/reports/${reportId}/confirm`,
      {
        method: 'PATCH',
        includeCsrf: true,
        body: { results },
      }
    );
  },

  grantDoctorPermission(
    reportId: string,
    doctorId: string,
    notes?: string
  ): Promise<{ permission: ReportPermissionDto; message: string }> {
    return apiRequest<{ permission: ReportPermissionDto; message: string }>(
      `/api/reports/${reportId}/permissions`,
      {
        method: 'POST',
        includeCsrf: true,
        body: { doctorId, notes },
      }
    );
  },

  revokeDoctorPermission(reportId: string, doctorId: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(
      `/api/reports/${reportId}/permissions/${doctorId}`,
      {
        method: 'DELETE',
        includeCsrf: true,
      }
    );
  },

  deleteReport(reportId: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/api/reports/${reportId}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  async fetchReportBlob(params: {
    reportId: string;
    disposition: 'inline' | 'attachment';
    asDoctor?: boolean;
  }): Promise<Blob> {
    const base = params.asDoctor
      ? `/api/doctor/reports/${params.reportId}/download`
      : `/api/reports/${params.reportId}/download`;
    const accessToken = await getSupabaseAccessToken();
    const response = await fetch(resolveApiUrl(`${base}?disposition=${params.disposition}`), {
      method: 'GET',
      credentials: 'include',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      const data = contentType.includes('application/json') ? await response.json() : {};
      throw new ApiRequestError(
        response.status,
        data?.error?.message || 'Unable to access medical report file.',
        data?.error?.code || 'REPORT_ACCESS_DENIED'
      );
    }
    return response.blob();
  },

  listDoctorSharedReports(): Promise<{ reports: MedicalReportDto[] }> {
    return apiRequest<{ reports: MedicalReportDto[] }>('/api/doctor/reports');
  },

  getDoctorSharedReport(reportId: string): Promise<{ report: MedicalReportDto }> {
    return apiRequest<{ report: MedicalReportDto }>(`/api/doctor/reports/${reportId}`);
  },
};
