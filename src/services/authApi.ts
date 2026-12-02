import {
  apiRequest,
  ApiRequestError,
  setCsrfToken,
  type ApiErrorPayload,
} from './apiClient';

export { ApiRequestError, setCsrfToken, type ApiErrorPayload };
export type UserRole = 'PATIENT' | 'DOCTOR' | 'ADMIN';
export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED';
export type DoctorVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'NEEDS_ADDITIONAL_INFO';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: AccountStatus;
  doctorProfile: {
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName: string | null;
    verificationStatus: DoctorVerificationStatus;
  } | null;
  createdAt: string;
}

function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    fallbackErrorMessage: 'Unable to complete request. Please try again.',
  });
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  csrfToken: string | null;
}

export interface AuthActionResponse {
  user: AuthUser;
  csrfToken?: string;
  message: string;
}

export interface DevOutboxResponse {
  devOnlyWarning: string;
  emails: Array<{
    id: string;
    toMasked: string;
    subject: string;
    kind: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
    actionUrl: string;
    createdAt: string;
    devOnlyNotice: string;
  }>;
  smsOtps: Array<{
    id: string;
    phoneMasked: string;
    otp: string;
    createdAt: string;
    devOnlyNotice: string;
  }>;
}

export const authApi = {
  async getMe(): Promise<AuthSessionResponse> {
    const res = await apiFetch<AuthSessionResponse>('/api/auth/me');
    setCsrfToken(res.csrfToken);
    return res;
  },

  async registerPatient(payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }): Promise<AuthActionResponse> {
    const res = await apiFetch<AuthActionResponse>('/api/auth/register/patient', {
      method: 'POST',
      body: payload,
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  async registerDoctor(payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    specialization: string;
    qualification: string;
    medicalRegistrationNumber: string;
    experience: number;
    clinicName?: string;
    acceptTerms: boolean;
  }): Promise<AuthActionResponse> {
    const res = await apiFetch<AuthActionResponse>('/api/auth/register/doctor', {
      method: 'POST',
      body: payload,
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  async login(payload: { email: string; password: string }): Promise<AuthActionResponse> {
    const res = await apiFetch<AuthActionResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  async logout(): Promise<{ message: string }> {
    const res = await apiFetch<{ message: string }>('/api/auth/logout', {
      method: 'POST',
      includeCsrf: true,
    });
    setCsrfToken(null);
    return res;
  },

  verifyEmail(token: string): Promise<AuthActionResponse> {
    return apiFetch<AuthActionResponse>('/api/auth/verify-email', {
      method: 'POST',
      body: { token },
    });
  },

  resendVerification(email: string): Promise<{ message: string }> {
    return apiFetch<{ message: string }>('/api/auth/resend-verification', {
      method: 'POST',
      body: { email },
    });
  },

  sendPhoneOtp(phone?: string): Promise<{ message: string; devMockProvider?: boolean }> {
    return apiFetch<{ message: string; devMockProvider?: boolean }>('/api/auth/send-phone-otp', {
      method: 'POST',
      includeCsrf: true,
      body: phone ? { phone } : {},
    });
  },

  async verifyPhoneOtp(otp: string): Promise<AuthActionResponse> {
    const res = await apiFetch<AuthActionResponse>('/api/auth/verify-phone-otp', {
      method: 'POST',
      includeCsrf: true,
      body: { otp },
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  forgotPassword(email: string): Promise<{ message: string }> {
    return apiFetch<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
  },

  resetPassword(payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    return apiFetch<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: payload,
    });
  },

  getDevOutbox(): Promise<DevOutboxResponse> {
    return apiFetch<DevOutboxResponse>('/api/auth/dev/outbox');
  },

  checkProtectedScope(scope: 'patient' | 'doctor' | 'admin'): Promise<{
    scope: string;
    message: string;
  }> {
    return apiFetch<{ scope: string; message: string }>(`/api/protected/${scope}`);
  },
};
