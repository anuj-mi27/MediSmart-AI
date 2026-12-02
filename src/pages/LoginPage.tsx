import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Lock } from 'lucide-react';
import { PasswordInput } from '../components/auth/PasswordInput';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';
import { isValidEmail } from '../utils/validation';

interface LoginErrors {
  email?: string;
  password?: string;
}

export function LoginPage() {
  useDocumentTitle('Login');
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser, refreshSession } = useAuth();
  const routeState = (location.state ?? {}) as { from?: string; sessionExpired?: boolean };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [serverError, setServerError] = useState<string | null>(
    routeState.sessionExpired ? 'Your session has expired. Please sign in again.' : null
  );
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setNeedsEmailVerification(false);

    const nextErrors: LoginErrors = {};
    if (!isValidEmail(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Please enter your password.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const response = await authApi.login({ email: email.trim(), password });
      setUser(response.user);
      await refreshSession();

      if (!response.user.emailVerified) {
        navigate('/verify-pending', { replace: true });
      } else if (!response.user.phoneVerified) {
        navigate('/verify-phone', { replace: true });
      } else if (response.user.role === 'PATIENT') {
        navigate('/patient/dashboard', { replace: true });
      } else if (response.user.role === 'DOCTOR') {
        navigate('/doctor/dashboard', { replace: true });
      } else if (response.user.role === 'ADMIN') {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/auth-success', { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setServerError(err.message);
        if (err.code === 'EMAIL_NOT_CONFIRMED') {
          setNeedsEmailVerification(true);
        }
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <Badge variant="teal" className="mb-2.5">
            Secure Sign In
          </Badge>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Sign in to MediSmart AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your verified patient, doctor, or administrator session.
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <div className="space-y-1">
            <p>{serverError}</p>
            {needsEmailVerification && (
              <Link
                to="/verify-pending"
                className="inline-block text-xs font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-800"
              >
                Resend verification email
              </Link>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        <Input
          id="login-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          disabled={isSubmitting}
          required
        />

        <div className="space-y-1">
          <PasswordInput
            id="login-password"
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={isSubmitting}
            required
          />
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-teal-700 hover:text-teal-800 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          fullWidth
        >
          Login
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-teal-700 hover:text-teal-800 hover:underline">
          Register
        </Link>
      </div>
    </Card>
  );
}
