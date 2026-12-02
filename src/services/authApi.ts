import {
  apiRequest,
  ApiRequestError,
  setCsrfToken,
  type ApiErrorPayload,
} from './apiClient';
import { getAuthRedirectUrl, isSupabaseConfigured, supabase } from '../lib/supabase';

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

function mapSupabaseAuthError(err: { message?: string; status?: number }): ApiRequestError {
  const msg = err.message ?? 'Authentication request failed.';
  const lower = msg.toLowerCase();

  if (lower.includes('email not confirmed')) {
    return new ApiRequestError(
      403,
      'Please verify your email address before signing in. Check your inbox or request a new verification link.',
      'EMAIL_NOT_CONFIRMED'
    );
  }
  if (lower.includes('invalid login credentials')) {
    return new ApiRequestError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return new ApiRequestError(
      409,
      'An account with this email address is already registered. Please sign in or reset your password.',
      'EMAIL_ALREADY_REGISTERED'
    );
  }
  if (lower.includes('rate limit') || err.status === 429) {
    return new ApiRequestError(
      429,
      'Too many authentication attempts. Please wait a moment and try again.',
      'RATE_LIMITED'
    );
  }
  if (lower.includes('sending confirmation email') || lower.includes('smtp') || lower.includes('email')) {
    return new ApiRequestError(
      502,
      `Verification email could not be delivered: ${msg}`,
      'EMAIL_DELIVERY_FAILED'
    );
  }
  if (lower.includes('expired') || lower.includes('otp_expired')) {
    return new ApiRequestError(
      400,
      'This verification or recovery link has expired. Please request a new one.',
      'TOKEN_EXPIRED'
    );
  }

  return new ApiRequestError(err.status || 400, msg, 'SUPABASE_AUTH_ERROR');
}

export const authApi = {
  async getMe(): Promise<AuthSessionResponse> {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        return { authenticated: false, user: null, csrfToken: null };
      }
    }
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
    if (isSupabaseConfigured && supabase) {
      await apiFetch<{ available: boolean }>('/api/auth/register/check', {
        method: 'POST',
        body: { email: payload.email, phone: payload.phone },
      });

      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          emailRedirectTo: getAuthRedirectUrl('/verify-email'),
          data: {
            full_name: payload.fullName.trim(),
            phone: payload.phone.trim(),
            requested_role: 'PATIENT',
          },
        },
      });

      if (error) {
        throw mapSupabaseAuthError(error);
      }
      if (!data.user) {
        throw new ApiRequestError(500, 'Unable to create Supabase user account.', 'SUPABASE_SIGNUP_FAILED');
      }
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new ApiRequestError(
          409,
          'An account with this email address is already registered. Please sign in or reset your password.',
          'EMAIL_ALREADY_REGISTERED'
        );
      }

      return apiFetch<AuthActionResponse>('/api/auth/register/patient', {
        method: 'POST',
        body: {
          fullName: payload.fullName,
          email: payload.email,
          phone: payload.phone,
          supabaseUserId: data.user.id,
          acceptTerms: payload.acceptTerms,
        },
      });
    }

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
    if (isSupabaseConfigured && supabase) {
      await apiFetch<{ available: boolean }>('/api/auth/register/check', {
        method: 'POST',
        body: {
          email: payload.email,
          phone: payload.phone,
          medicalRegistrationNumber: payload.medicalRegistrationNumber,
        },
      });

      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          emailRedirectTo: getAuthRedirectUrl('/verify-email'),
          data: {
            full_name: payload.fullName.trim(),
            phone: payload.phone.trim(),
            requested_role: 'DOCTOR',
            specialization: payload.specialization.trim(),
            qualification: payload.qualification.trim(),
            medical_registration_number: payload.medicalRegistrationNumber.trim().toUpperCase(),
            experience: payload.experience,
            clinic_name: payload.clinicName?.trim() || null,
          },
        },
      });

      if (error) {
        throw mapSupabaseAuthError(error);
      }
      if (!data.user) {
        throw new ApiRequestError(500, 'Unable to create Supabase user account.', 'SUPABASE_SIGNUP_FAILED');
      }
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new ApiRequestError(
          409,
          'An account with this email address is already registered. Please sign in or reset your password.',
          'EMAIL_ALREADY_REGISTERED'
        );
      }

      return apiFetch<AuthActionResponse>('/api/auth/register/doctor', {
        method: 'POST',
        body: {
          fullName: payload.fullName,
          email: payload.email,
          phone: payload.phone,
          supabaseUserId: data.user.id,
          specialization: payload.specialization,
          qualification: payload.qualification,
          medicalRegistrationNumber: payload.medicalRegistrationNumber,
          experience: payload.experience,
          clinicName: payload.clinicName,
          acceptTerms: payload.acceptTerms,
        },
      });
    }

    const res = await apiFetch<AuthActionResponse>('/api/auth/register/doctor', {
      method: 'POST',
      body: payload,
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  async login(payload: { email: string; password: string }): Promise<AuthActionResponse> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: payload.email.trim(),
        password: payload.password,
      });

      if (error) {
        throw mapSupabaseAuthError(error);
      }
      if (!data.session) {
        throw new ApiRequestError(
          403,
          'Please verify your email address before signing in.',
          'EMAIL_NOT_CONFIRMED'
        );
      }

      await supabase.auth.getUser();
      return apiFetch<AuthActionResponse>('/api/auth/supabase/sync', {
        method: 'POST',
      });
    }

    const res = await apiFetch<AuthActionResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },

  async logout(): Promise<{ message: string }> {
    if (isSupabaseConfigured && supabase) {
      await apiFetch<{ message: string }>('/api/auth/logout', {
        method: 'POST',
        includeCsrf: true,
      }).catch(() => undefined);
      await supabase.auth.signOut();
      setCsrfToken(null);
      return { message: 'Signed out successfully.' };
    }

    const res = await apiFetch<{ message: string }>('/api/auth/logout', {
      method: 'POST',
      includeCsrf: true,
    });
    setCsrfToken(null);
    return res;
  },

  async syncSupabaseSession(): Promise<AuthActionResponse> {
    return apiFetch<AuthActionResponse>('/api/auth/supabase/sync', {
      method: 'POST',
    });
  },

  verifyEmail(token: string): Promise<AuthActionResponse> {
    return apiFetch<AuthActionResponse>('/api/auth/verify-email', {
      method: 'POST',
      body: { token },
    });
  },

  async resendVerification(email: string): Promise<{ message: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: getAuthRedirectUrl('/verify-email'),
        },
      });
      if (error) {
        throw mapSupabaseAuthError(error);
      }
      return {
        message:
          'If an unverified account matches that email address, a new confirmation link has been sent.',
      };
    }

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

  async forgotPassword(email: string): Promise<{ message: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: getAuthRedirectUrl('/reset-password'),
      });
      if (error) {
        throw mapSupabaseAuthError(error);
      }
      return {
        message:
          'If an account matches that email address, a password reset link has been sent.',
      };
    }

    return apiFetch<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
  },

  async resetPassword(payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.updateUser({
        password: payload.password,
      });
      if (error) {
        throw mapSupabaseAuthError(error);
      }
      await supabase.auth.signOut().catch(() => undefined);
      return {
        message: 'Your password has been updated. Please sign in with your new password.',
      };
    }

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
