import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { DevOutboxPanel } from '../components/auth/DevOutboxPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';
import { isValidEmail } from '../utils/validation';

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password');

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!isValidEmail(email)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError(undefined);

    setIsSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setSubmittedMessage(res.message);
    } catch (err) {
      setServerError(
        err instanceof ApiRequestError
          ? err.message
          : 'Unable to process your request right now.'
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
            Password Recovery
          </Badge>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Forgot your password?
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter your account email to receive a time-limited password reset link.
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      {submittedMessage ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Check your inbox</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">{submittedMessage}</p>
            </div>
          </div>

          <DevOutboxPanel filterKind="emails" />

          <div className="flex justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSubmittedMessage(null);
                setEmail('');
              }}
            >
              Try Another Email
            </Button>
            <Button variant="primary" size="sm" to="/login">
              Return to Login
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <Input
            id="forgot-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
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
            Send Reset Link
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-teal-700 hover:text-teal-800 hover:underline">
          Back to Login
        </Link>
      </div>
    </Card>
  );
}
