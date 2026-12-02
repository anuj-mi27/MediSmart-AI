import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, CheckCircle2, Copy, IdCard, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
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
  patientCode?: string | null;
  doctorCode?: string | null;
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
  const displayEntityId =
    displayRole === 'DOCTOR'
      ? user?.doctorProfile?.doctorCode ?? state.doctorCode ?? null
      : user?.patientCode ?? state.patientCode ?? null;
  const displayDoctorStatus =
    user?.doctorProfile?.verificationStatus ?? state.doctorVerificationStatus ?? 'PENDING';

  const [emailInput, setEmailInput] = useState(displayEmail);
  const [copiedId, setCopiedId] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    state.message ? { type: 'success', message: state.message } : null
  );

  const handleCopyId = async () => {
    if (!displayEntityId) return;
    try {
      await navigator.clipboard.writeText(displayEntityId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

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

  const dashboardPath =
    displayRole === 'DOCTOR'
      ? '/doctor/dashboard'
      : displayRole === 'ADMIN'
        ? '/admin/dashboard'
        : '/patient/dashboard';

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="border-b border-slate-100 pb-5">
        <Badge variant="amber" className="mb-2.5">
          Email Verification Required
        </Badge>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Verify your email address
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          Please confirm your email address using the link sent to your inbox before accessing
          your MediSmart AI portal.
        </p>
      </div>

      {/* Generated Patient / Doctor ID */}
      {displayEntityId && (
        <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <IdCard className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-teal-800">
                  {displayRole === 'DOCTOR' ? 'Your Doctor ID' : 'Your Patient ID'}
                </p>
                <p className="font-mono text-base font-bold text-slate-900">{displayEntityId}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyId}
              leftIcon={
                copiedId ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
              className="bg-white"
            >
              {copiedId ? 'Copied' : 'Copy ID'}
            </Button>
          </div>
        </div>
      )}

      {/* Verification Status */}
      <div className="mt-5 space-y-3">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-3">
            <Mail
              className={`h-5 w-5 ${user?.emailVerified ? 'text-emerald-600' : 'text-teal-600'}`}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">Email Verification</p>
              <p className="text-xs text-slate-500">
                {displayEmail ? `Sent to ${displayEmail}` : 'Click the secure link in your inbox'}
              </p>
            </div>
          </div>
          <Badge variant={user?.emailVerified ? 'emerald' : 'amber'}>
            {user?.emailVerified ? 'Verified' : 'Pending'}
          </Badge>
        </div>

        {displayRole === 'DOCTOR' && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
              <span>
                <strong>Doctor Approval Status:</strong> Clinical privileges remain restricted
                until administrator credential review is approved.
              </span>
            </div>
            <Badge variant={displayDoctorStatus === 'VERIFIED' ? 'emerald' : 'amber'}>
              {displayDoctorStatus}
            </Badge>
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
          {!displayEmail && (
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
          <Button variant="primary" to={dashboardPath} fullWidth>
            Continue to Dashboard
          </Button>
        ) : (
          <Button variant="primary" to="/login" fullWidth>
            Sign In After Confirming Email
          </Button>
        )}
      </div>

      <DevOutboxPanel filterKind="emails" />

      <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
        Need help?{' '}
        <Link to="/contact" className="font-medium text-teal-700 hover:underline">
          Contact Support
        </Link>
      </div>
    </Card>
  );
}
