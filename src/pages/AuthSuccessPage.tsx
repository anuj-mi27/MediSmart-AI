import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LoadingSpinner } from '../components/ui/StateFeedback';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';

export function AuthSuccessPage() {
  useDocumentTitle('Authenticated Session');
  const navigate = useNavigate();
  const { user, isLoading, logout } = useAuth();

  const [rbacFeedback, setRbacFeedback] = useState<string | null>(null);
  const [checkingScope, setCheckingScope] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  if (isLoading) {
    return <LoadingSpinner label="Verifying active session..." />;
  }

  if (!user) {
    return (
      <Card padding="lg" className="text-center shadow-sm">
        <Badge variant="amber">No Active Session</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
          You are not signed in
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in or create an account to view your verification status.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="primary" to="/login">
            Login
          </Button>
          <Button variant="outline" to="/register">
            Register
          </Button>
        </div>
      </Card>
    );
  }

  const handleTestRbac = async (scope: 'patient' | 'doctor' | 'admin') => {
    setCheckingScope(scope);
    setRbacFeedback(null);
    try {
      const res = await authApi.checkProtectedScope(scope);
      setRbacFeedback(`Allowed (${scope.toUpperCase()}): ${res.message}`);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setRbacFeedback(`Blocked (${err.status} ${err.code}): ${err.message}`);
      } else {
        setRbacFeedback('Authorization check failed.');
      }
    } finally {
      setCheckingScope(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setRbacFeedback('Unable to sign out cleanly. Please refresh and try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <Badge variant="emerald" className="mb-2.5">
            Session Active
          </Badge>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Welcome, {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{user.email}</p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
          <UserCheck className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      {/* Verification & Status Summary */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-medium text-slate-500">Assigned Role</p>
          <p className="mt-1 font-display text-base font-bold text-slate-900">{user.role}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-medium text-slate-500">Account Status</p>
          <p className="mt-1 font-display text-base font-bold text-slate-900">
            {user.accountStatus}
          </p>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5">
          <span className="text-sm font-medium text-slate-700">Email Verified</span>
          <Badge variant={user.emailVerified ? 'emerald' : 'amber'}>
            {user.emailVerified ? 'Verified' : 'Pending'}
          </Badge>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5">
          <span className="text-sm font-medium text-slate-700">
            {user.role === 'DOCTOR' ? 'Doctor ID' : user.role === 'PATIENT' ? 'Patient ID' : 'Account ID'}
          </span>
          <span className="font-mono text-xs font-semibold text-slate-900">
            {user.role === 'DOCTOR'
              ? user.doctorProfile?.doctorCode || user.id
              : user.patientCode || user.id}
          </span>
        </div>
      </div>

      {user.role === 'DOCTOR' && user.doctorProfile && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Stethoscope className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Doctor Profile
            </span>
            <Badge
              variant={
                user.doctorProfile.verificationStatus === 'VERIFIED' ? 'emerald' : 'amber'
              }
            >
              {user.doctorProfile.verificationStatus}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {user.doctorProfile.specialization} · {user.doctorProfile.qualification} · Reg #{' '}
            {user.doctorProfile.medicalRegistrationNumber}
          </p>
          {user.doctorProfile.verificationStatus !== 'VERIFIED' && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Clinician privileges remain inactive until an administrator verifies your
                credentials in Phase 3.
              </span>
            </p>
          )}
        </div>
      )}

      {/* Phase 2 RBAC Verification Check */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />
          <span>Server-Side Role Access Check (Phase 2)</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Test live server authorization against protected role endpoints. Full dashboards launch in
          Phase 3.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            isLoading={checkingScope === 'patient'}
            onClick={() => handleTestRbac('patient')}
          >
            Test Patient Route
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={checkingScope === 'doctor'}
            onClick={() => handleTestRbac('doctor')}
          >
            Test Doctor Route
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={checkingScope === 'admin'}
            onClick={() => handleTestRbac('admin')}
          >
            Test Admin Route
          </Button>
        </div>

        {rbacFeedback && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
            <span>{rbacFeedback}</span>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
        {!user.emailVerified && (
          <Button variant="primary" to="/verify-pending">
            Complete Email Verification
          </Button>
        )}
        {user.role === 'PATIENT' && user.emailVerified && (
          <Button variant="primary" to="/patient/dashboard">
            Open Patient Dashboard
          </Button>
        )}
        {user.role === 'DOCTOR' && user.emailVerified && (
          <Button variant="primary" to="/doctor/dashboard">
            Open Doctor Dashboard
          </Button>
        )}
        {user.role === 'ADMIN' && user.emailVerified && (
          <Button variant="primary" to="/admin/dashboard">
            Open Admin Portal
          </Button>
        )}
        <Button variant="outline" to="/">
          Return Home
        </Button>
        <Button
          variant="navy"
          isLoading={loggingOut}
          onClick={handleLogout}
          leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
        >
          Logout
        </Button>
      </div>
    </Card>
  );
}
