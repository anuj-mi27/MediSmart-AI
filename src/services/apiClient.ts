import { getSupabaseAccessToken } from '../lib/supabase';

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, string[]>;
  };
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    message: string,
    code = 'REQUEST_FAILED',
    details?: Record<string, string[]>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(/(?:^|;\s*)medismart_csrf=([^;]+)/);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return inMemoryCsrfToken;
}

/**
 * Resolves frontend API requests cleanly against:
 * - Same-origin `/api/...` routes (Vercel serverless functions or Vite dev proxy)
 * - External backend origins configured via `VITE_API_URL` (e.g. `https://api.example.com/api`)
 */
export function resolveApiUrl(path: string): string {
  const configuredRaw =
    import.meta.env.VITE_API_URL?.trim() ||
    import.meta.env.VITE_API_BASE_URL?.trim() ||
    '';

  if (!configuredRaw) {
    return path;
  }

  const normalizedBase = configuredRaw.replace(/\/+$/, '');
  if (normalizedBase.endsWith('/api') && path.startsWith('/api')) {
    return `${normalizedBase}${path.slice(4)}`;
  }

  return `${normalizedBase}${path}`;
}

export function formatHttpFallbackMessage(status: number, fallbackMessage: string): string {
  if (status === 404) {
    return 'API endpoint could not be reached (HTTP 404). Please verify backend deployment and routing.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Server is temporarily unavailable (HTTP ${status}). Please check backend connectivity and configuration.`;
  }
  if (status >= 500) {
    return `A server error occurred (HTTP ${status}). Please try again shortly.`;
  }
  return fallbackMessage;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
    fallbackErrorMessage?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.includeCsrf) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const accessToken = await getSupabaseAccessToken();
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path), {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      'Unable to connect to the server. Please check your internet connection and verify the API service is reachable.',
      'NETWORK_ERROR'
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  let data: (T & ApiErrorPayload) | null = null;
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as T & ApiErrorPayload;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const fallback = formatHttpFallbackMessage(
      response.status,
      options.fallbackErrorMessage || 'Unable to complete request. Please try again.'
    );
    throw new ApiRequestError(
      response.status,
      data?.error?.message || fallback,
      data?.error?.code || 'REQUEST_FAILED',
      data?.error?.details
    );
  }

  return (data ?? {}) as T;
}
