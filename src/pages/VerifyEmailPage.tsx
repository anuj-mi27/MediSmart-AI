import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ApiRequestError, authApi, type AuthActionResponse } from '../services/authApi';

// Deduplicates verification calls across React StrictMode double-mounts
const verificationAttemptCache = new Map<string, Promise<AuthActionResponse>>();

async function completeSupabaseEmailVerification(params: {
  code: string;
  tokenHash: string;
  otpType: string;
}): Promise<AuthActionResponse> {
  if (!supabase) {
    throw new ApiRequestError(500, 'Supabase client is not configured.', 'SUPABASE_NOT_CONFIGURED');
  }

  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) {
      throw new ApiRequestError(
        400,
        error.message || 'This verification link is invalid or has expired.',
        'TOKEN_EXPIRED'
      );
    }
  } else if (params.tokenHash) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: params.tokenHash,
      type: (params.otpType as 'signup' | 'email' | 'magiclink') || 'signup',
    });
    if (error) {
      throw new ApiRequestError(
        400,
        error.message || 'This verification link is invalid or has expired.',
        'TOKEN_EXPIRED'
      );
    }
  } else {
    // Implicit/hash fragment or existing session
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) {
      throw new ApiRequestError(
        400,
        'Verification link is invalid or has expired. Please request a new verification email.',
        'TOKEN_EXPIRED'
      );
    }
  }

  return authApi.syncSupabaseSession();
}

function verifyOnce(cacheKey: string, runner: () => Promise<AuthActionResponse>): Promise<AuthActionResponse> {
  const existing = verificationAttemptCache.get(cacheKey);
  if (existing) return existing;
  const request = runner();
  verificationAttemptCache.set(cacheKey, request);
  return request;
}

export function VerifyEmailPage() {
  useDocumentTitle('Email Verification');
  const [searchParams] = useSearchParams();
  const { user, refreshSession, setUser } = useAuth();

  const token = searchParams.get('token')?.trim() ?? '';
  const code = searchParams.get('code')?.trim() ?? '';
  const tokenHash = searchParams.get('token_hash')?.trim() ?? '';
  const otpType = searchParams.get('type')?.trim() ?? 'signup';
  const queryError =
    searchParams.get('error_description')?.trim() || searchParams.get('error')?.trim() || '';

  const hashParams =
    typeof window !== 'undefined' && window.location.hash
      ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
      : new URLSearchParams();
  const hashError =
    hashParams.get('error_description')?.trim() || hashParams.get('error')?.trim() || '';
  const hasHashSession = Boolean(hashParams.get('access_token'));

  const resolvedError = queryError || hashError;
  const hasSupabaseCallback =
    isSupabaseConfigured && Boolean(code || tokenHash || hasHashSession);
  const hasVerificationInput = Boolean(token || hasSupabaseCallback);

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    resolvedError || !hasVerificationInput ? 'error' : 'loading'
  );
  const [message, setMessage] = useState<string>(
    resolvedError
      ? resolvedError
      : hasVerificationInput
        ? 'Verifying your email address...'
        : 'No verification token was provided in the link.'
  );

  useEffect(() => {
    if (resolvedError || !hasVerificationInput) return;

    let active = true;
    const cacheKey = token || code || tokenHash || window.location.hash || 'supabase-session';
    const runner = hasSupabaseCallback
      ? () => completeSupabaseEmailVerification({ code, tokenHash, otpType })
      : () => authApi.verifyEmail(token);

    verifyOnce(cacheKey, runner)
      .then(async (res) => {
        if (!active) return;
        setUser(res.user);
        await refreshSession();
        if (!active) return;
        setStatus('success');
        setMessage('Your email address has been verified.');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to verify email link. It may have expired or already been used.'
        );
      });

    return () => {
      active = false;
    };
  }, [resolvedError, hasVerificationInput, hasSupabaseCallback, token, code, tokenHash, otpType, refreshSession, setUser]);

  return (
    <Card padding="lg" className="text-center shadow-sm">
      {status === 'loading' && (
        <div className="py-6">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-teal-600" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
            Verifying Email Address
          </h1>
          <p className="mt-2 text-sm text-slate-600">{message}</p>
        </div>
      )}

      {status === 'success' && (
        <div className="py-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="emerald" className="mt-4">
            Email Verified
          </Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
            Your email is verified
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            {user ? (
              <Button
                variant="primary"
                to={
                  user.role === 'DOCTOR'
                    ? '/doctor/dashboard'
                    : user.role === 'ADMIN'
                      ? '/admin/dashboard'
                      : '/patient/dashboard'
                }
              >
                Continue to Dashboard
              </Button>
            ) : (
              <Button variant="primary" to="/login">
                Sign In to Continue
              </Button>
            )}
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="py-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600">
            <XCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="amber" className="mt-4">
            Verification Failed
          </Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
            Unable to verify email
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Button variant="primary" to="/verify-pending">
              Request New Verification Link
            </Button>
            <Button variant="outline" to="/login">
              Back to Login
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
