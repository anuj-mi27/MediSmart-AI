import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Phone, Send, ShieldCheck } from 'lucide-react';
import { DevOutboxPanel } from '../components/auth/DevOutboxPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { LoadingSpinner } from '../components/ui/StateFeedback';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';
import { isValidPhone } from '../utils/validation';

const OTP_COOLDOWN_SECONDS = 60;

export function VerifyPhonePage() {
  useDocumentTitle('Phone OTP Verification');
  const navigate = useNavigate();
  const { user, isLoading, hasActiveSession, sessionExpired, refreshSession, setUser } = useAuth();

  const [phone, setPhone] = useState(user?.phone ?? '');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [devMockActive, setDevMockActive] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user?.phone && !phone) {
      setPhone(user.phone);
    }
  }, [user?.phone, phone]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  if (isLoading) {
    return <LoadingSpinner label="Checking authentication session..." />;
  }

  if (!user || !hasActiveSession) {
    return (
      <Card padding="lg" className="text-center shadow-sm">
        <Badge variant="amber">
          {sessionExpired ? 'Session Expired' : 'Session Required'}
        </Badge>
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
          {sessionExpired ? 'Your session has expired' : 'Sign in to verify your phone'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {sessionExpired
            ? 'For your security, please sign in again before requesting a phone verification OTP.'
            : 'Phone OTP verification requires an active, email-confirmed MediSmart AI session.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="primary" to="/login">
            Go to Login
          </Button>
          <Button variant="outline" to="/register">
            Register
          </Button>
        </div>
      </Card>
    );
  }

  if (!user.emailVerified) {
    return (
      <Card padding="lg" className="text-center shadow-sm">
        <Badge variant="amber">Email Verification Required</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
          Verify your email first
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Please confirm your email address ({user.email}) before completing phone OTP verification.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="primary" to="/verify-pending">
            Go to Email Verification
          </Button>
        </div>
      </Card>
    );
  }

  if (user.phoneVerified) {
    return (
      <Card padding="lg" className="text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <Badge variant="emerald" className="mt-4">
          Phone Verified
        </Badge>
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
          Your phone number is already verified
        </h1>
        <p className="mt-2 text-sm text-slate-600">Verified number: {user.phone}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="primary" to={user.emailVerified ? '/auth-success' : '/verify-pending'}>
            {user.emailVerified ? 'View Account Status' : 'Complete Email Verification'}
          </Button>
        </div>
      </Card>
    );
  }

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const targetPhone = (phone || user.phone).trim();
    if (!isValidPhone(targetPhone)) {
      setErrorMessage('Please enter a valid phone number (7–15 digits).');
      return;
    }

    setSendingOtp(true);
    try {
      const res = otpSent
        ? await authApi.resendPhoneOtp(targetPhone)
        : await authApi.sendPhoneOtp(targetPhone);
      setOtpSent(true);
      setCooldownSeconds(res.cooldownSeconds ?? OTP_COOLDOWN_SECONDS);
      setDevMockActive(Boolean(res.devMockProvider));
      setStatusMessage(res.message);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        await refreshSession();
        setErrorMessage('Your session has expired. Please sign in again to request an OTP.');
      } else {
        setErrorMessage(
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to send OTP right now. Please try again.'
        );
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMessage('Please enter the 6-digit verification code.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await authApi.verifyPhoneOtp(cleanOtp);
      setUser(res.user);
      navigate(res.user.emailVerified ? '/auth-success' : '/verify-pending', { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        await refreshSession();
        setErrorMessage('Your session has expired. Please sign in again to verify your phone.');
      } else {
        setErrorMessage(
          err instanceof ApiRequestError
            ? err.message
            : 'Invalid or expired verification code.'
        );
      }
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <Badge variant="teal" className="mb-2.5">
            SMS Verification
          </Badge>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Verify your phone number
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Request a one-time 6-digit SMS code and enter it below.
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <Phone className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p>{statusMessage}</p>
            {devMockActive && (
              <p className="mt-1 text-xs font-medium text-amber-800">
                Development-only mock SMS provider active — inspect the Dev Outbox below for the
                generated OTP.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Step 1: Request OTP */}
      <form onSubmit={handleSendOtp} className="mt-6 space-y-3">
        <Input
          id="otp-phone"
          label="Phone Number"
          type="tel"
          placeholder="+91 98765 43210"
          value={phone || user.phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={sendingOtp || verifyingOtp}
          required
        />
        <Button
          type="submit"
          variant={otpSent ? 'outline' : 'primary'}
          size="md"
          isLoading={sendingOtp}
          disabled={verifyingOtp || cooldownSeconds > 0}
          leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
          fullWidth
        >
          {cooldownSeconds > 0
            ? `Resend OTP in ${cooldownSeconds}s`
            : otpSent
              ? 'Resend 6-Digit OTP'
              : 'Send 6-Digit OTP'}
        </Button>
      </form>

      {/* Step 2: Enter OTP */}
      <form
        onSubmit={handleVerifyOtp}
        className="mt-6 space-y-4 border-t border-slate-100 pt-5"
      >
        <Input
          id="otp-code"
          label="6-Digit Verification Code"
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="000000"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          disabled={verifyingOtp}
          hint="Maximum 5 verification attempts per issued code."
          required
        />
        <Button
          type="submit"
          variant="navy"
          size="lg"
          isLoading={verifyingOtp}
          disabled={sendingOtp || otp.length !== 6}
          leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          fullWidth
        >
          Verify Phone Number
        </Button>
      </form>

      <DevOutboxPanel filterKind="sms" />
    </Card>
  );
}
