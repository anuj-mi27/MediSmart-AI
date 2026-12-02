import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { PasswordInput } from '../components/auth/PasswordInput';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ApiRequestError, authApi } from '../services/authApi';

export function ResetPasswordPage() {
  useDocumentTitle('Reset Password');
  const [searchParams] = useSearchParams();
  const { setUser } = useAuth();

  const urlToken = searchParams.get('token')?.trim() ?? '';
  const code = searchParams.get('code')?.trim() ?? '';
  const tokenHash = searchParams.get('token_hash')?.trim() ?? '';
  const [token, setToken] = useState(urlToken);
  const [hasSupabaseRecovery, setHasSupabaseRecovery] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const sb = supabase;
    if (!isSupabaseConfigured || !sb) return;

    let active = true;
    const initRecovery = async () => {
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (error && active) {
          setServerError(error.message || 'Recovery link is invalid or has expired.');
          return;
        }
      } else if (tokenHash) {
        const { error } = await sb.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        });
        if (error && active) {
          setServerError(error.message || 'Recovery link is invalid or has expired.');
          return;
        }
      }

      const { data } = await sb.auth.getSession();
      if (data.session && active) {
        setHasSupabaseRecovery(true);
      }
    };

    void initRecovery();
    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if ((event === 'PASSWORD_RECOVERY' || session) && active) {
        setHasSupabaseRecovery(true);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [code, tokenHash]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const nextErrors: Record<string, string> = {};
    if (!hasSupabaseRecovery && !isSupabaseConfigured && token.trim().length < 16) {
      nextErrors.token = 'A valid password reset token is required.';
    }
    if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters long.';
    else if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      nextErrors.password = 'Include uppercase, lowercase, number, and special character.';
    }
    if (confirmPassword !== password || !confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const res = await authApi.resetPassword({
        token: token.trim(),
        password,
        confirmPassword,
      });
      setUser(null);
      setSuccessMessage(res.message);
    } catch (err) {
      setServerError(
        err instanceof ApiRequestError
          ? err.message
          : 'Unable to reset password. Your link may have expired.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <Badge variant="teal" className="mb-2.5">
            Password Reset
          </Badge>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Choose a new password
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Resetting your password invalidates all existing active sessions.
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {successMessage ? (
        <div className="mt-6 space-y-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Password Updated</h2>
            <p className="mt-2 text-sm text-slate-600">{successMessage}</p>
          </div>
          <Button variant="primary" to="/login" fullWidth>
            Sign In with New Password
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}

          {!urlToken && !isSupabaseConfigured && !hasSupabaseRecovery && (
            <Input
              id="reset-token"
              label="Reset Token"
              placeholder="Paste token from your reset email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              error={errors.token}
              disabled={isSubmitting}
              required
            />
          )}

          <PasswordInput
            id="reset-password"
            label="New Password"
            placeholder="Minimum 8 chars with symbol & number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={isSubmitting}
            required
          />

          <PasswordInput
            id="reset-confirm-password"
            label="Confirm New Password"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            disabled={isSubmitting}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            fullWidth
          >
            Confirm Password Reset
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        <Link to="/login" className="font-medium text-teal-700 hover:underline">
          Back to Login
        </Link>
      </div>
    </Card>
  );
}
