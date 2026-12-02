import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Mail, Phone, RefreshCw, ShieldAlert } from 'lucide-react';
import { DevOutboxPanel } from '../components/auth/DevOutboxPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';

interface VerifyPendingLocationState {
  justRegistered?: boolean;
  pendingEmail?: string;
  pendingRole?: 'PATIENT' | 'DOCTOR' | 'ADMIN';
  doctorVerificationStatus?: string;
  message?: string;
}

export function VerifyPendingPage() {
  useDocumentTitle('Verify Your Account');
  const { user, hasActiveSession } = useAuth();
  const location = useLocation();
  const state = (location.state ?? {}) as VerifyPendingLocationState;

  const displayEmail = user?.email ?? state.pendingEmail ?? '';
  const displayRole = user?.role ?? state.pendingRole;
  const displayDoctorStatus =
    user?.doctorProfile?.verificationStatus ?? state.doctorVerificationStatus ?? 'PENDING';

  const [emailInput, setEmailInput] = useState(displayEmail);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    state.message ? { type: 'success', message: state.message } : null
  );

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    const targetEmail = (displayEmail || emailInput).trim();
    if (!targetEmail) {
      setFeedback({ type: 'error', message: 'Please enter your email address.' });
      return;
    }

    setIsSending(true);
    setFeedback(null);
    try {
      const res = await authApi.resendVerification(targetEmail);
      setFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to resend verification email right now.',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="border-b border-slate-100 pb-5">
        <Badge variant="amber" className="mb-2.5">
          Verification Required
        </Badge>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Complete your account verification
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          Before accessing protected MediSmart AI features, please verify both your email address
          and phone number.
        </p>
      </div>

      {/* Checklist */}
      <div className="mt-6 space-y-3">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-3">
            <Mail
              className={`h-5 w-5 ${user?.emailVerified ? 'text-emerald-600' : 'text-teal-600'}`}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">1. Email Verification</p>
              <p className="text-xs text-slate-500">
                {displayEmail ? `Sent to ${displayEmail}` : 'Click the secure link in your inbox'}
              </p>
            </div>
          </div>
          <Badge variant={user?.emailVerified ? 'emerald' : 'amber'}>
            {user?.emailVerified ? 'Verified' : 'Pending'}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-3">
            <Phone
              className={`h-5 w-5 ${user?.phoneVerified ? 'text-emerald-600' : 'text-teal-600'}`}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">2. Phone OTP Verification</p>
              <p className="text-xs text-slate-500">Verify your mobile number via 6-digit SMS OTP</p>
            </div>
          </div>
          <Badge variant={user?.phoneVerified ? 'emerald' : 'amber'}>
            {user?.phoneVerified ? 'Verified' : 'Pending'}
          </Badge>
        </div>

        {displayRole === 'DOCTOR' && (
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
            <span>
              <strong>Clinician Review Status:</strong> {displayDoctorStatus} — Clinical privileges
              remain locked until administrator verification.
            </span>
          </div>
        )}
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-5 flex items-start gap-2.5 rounded-lg border p-3.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Resend email form */}
      {!user?.emailVerified && (
        <form onSubmit={handleResend} className="mt-6 space-y-3 border-t border-slate-100 pt-5">
          {!user?.email && (
            <Input
              id="resend-email"
              label="Account Email"
              type="email"
              placeholder="name@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              disabled={isSending}
              required
            />
          )}
          <Button
            type="submit"
            variant="outline"
            size="md"
            isLoading={isSending}
            leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            fullWidth
          >
            Resend Verification Email
          </Button>
        </form>
      )}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        {user && hasActiveSession && user.emailVerified ? (
          <Button variant="primary" to="/verify-phone" fullWidth>
            Continue to Phone OTP Verification
          </Button>
        ) : (
          <Button variant="primary" to="/login" fullWidth>
            Sign In After Confirming Email
          </Button>
        )}
      </div>

      <DevOutboxPanel />

      <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
        Need help?{' '}
        <Link to="/contact" className="font-medium text-teal-700 hover:underline">
          Contact Support
        </Link>
      </div>
    </Card>
  );
}
