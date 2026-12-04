import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  KeyRound,
  LogOut,
  Monitor,
  Shield,
  Trash2,
} from 'lucide-react';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Input } from '../../components/ui/Input';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import {
  patientApi,
  type ActiveSessionInfo,
  type PatientProfileData,
} from '../../services/patientApi';

export function PatientSettingsPage() {
  useDocumentTitle('Account Settings');
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [profile, setProfile] = useState<PatientProfileData | null>(null);
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Notification preferences
  const [emailPrefs, setEmailPrefs] = useState(true);
  const [apptPrefs, setApptPrefs] = useState(true);
  const [medPrefs, setMedPrefs] = useState(true);
  const [reportPrefs, setReportPrefs] = useState(true);
  const [accountPrefs, setAccountPrefs] = useState(true);
  const [inAppPrefs, setInAppPrefs] = useState(true);
  const [leadMinutes, setLeadMinutes] = useState(60);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<string | null>(null);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Session management
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Account deletion request
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [submittingDelete, setSubmittingDelete] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadSettingsData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [profileRes, sessionsRes, notifPrefsRes] = await Promise.all([
        patientApi.getProfile(),
        patientApi.getSessions(),
        patientApi.getNotificationPreferences(),
      ]);
      setProfile(profileRes.profile);
      setEmailPrefs(notifPrefsRes.preferences.emailNotifications);
      setApptPrefs(notifPrefsRes.preferences.appointmentNotifications);
      setMedPrefs(notifPrefsRes.preferences.medicationReminders);
      setReportPrefs(notifPrefsRes.preferences.reportNotifications);
      setAccountPrefs(notifPrefsRes.preferences.accountNotifications);
      setInAppPrefs(notifPrefsRes.preferences.inAppNotifications);
      setLeadMinutes(notifPrefsRes.preferences.reminderLeadMinutes);
      setSessions(sessionsRes.sessions);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load account settings.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  const handleSaveNotificationPrefs = async () => {
    setSavingPrefs(true);
    setPrefsFeedback(null);
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const [res] = await Promise.all([
        patientApi.updateProfile({
          emailNotificationsEnabled: emailPrefs,
          appointmentNotificationsEnabled: apptPrefs,
        }),
        patientApi.updateNotificationPreferences({
          emailNotifications: emailPrefs,
          appointmentNotifications: apptPrefs,
          medicationReminders: medPrefs,
          reportNotifications: reportPrefs,
          accountNotifications: accountPrefs,
          inAppNotifications: inAppPrefs,
          reminderLeadMinutes: leadMinutes,
          timezone: detectedTz,
        }),
      ]);
      setProfile(res.profile);
      setPrefsFeedback('Notification preferences updated.');
    } catch (err) {
      setPrefsFeedback(
        err instanceof ApiRequestError ? err.message : 'Unable to update preferences.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'Please fill in all password fields.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'New passwords do not match.' });
      return;
    }

    setChangingPassword(true);
    try {
      const res = await patientApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setPasswordFeedback({ type: 'success', message: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const sessionsRes = await patientApi.getSessions();
      setSessions(sessionsRes.sessions);
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        message:
          err instanceof ApiRequestError ? err.message : 'Unable to update password right now.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      await patientApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } finally {
      setRevokingId(null);
    }
  };

  const handleConfirmDeletionRequest = async () => {
    setDeleteFeedback(null);
    if (!deletePassword) {
      setDeleteFeedback({
        type: 'error',
        message: 'Please enter your current password to confirm this request.',
      });
      return;
    }

    setSubmittingDelete(true);
    try {
      const res = await patientApi.requestAccountDeletion({
        currentPassword: deletePassword,
        reason: deleteReason.trim() || undefined,
      });
      setDeleteFeedback({ type: 'success', message: res.message });
      setDeleteDialogOpen(false);
      setDeletePassword('');
      setDeleteReason('');
      await loadSettingsData();
    } catch (err) {
      setDeleteFeedback({
        type: 'error',
        message:
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to submit deletion request right now.',
      });
    } finally {
      setSubmittingDelete(false);
    }
  };

  if (isLoading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (loadError || !profile) {
    return (
      <ErrorState
        title="Unable to load settings"
        message={loadError ?? 'Settings unavailable.'}
        onRetry={loadSettingsData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <Card padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Account Overview</h2>
            <p className="mt-1 text-sm text-slate-600">
              {profile.fullName} · {profile.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald">Role: {profile.role}</Badge>
            <Button variant="outline" size="sm" to="/patient/profile">
              Edit Profile Details
            </Button>
          </div>
        </div>
      </Card>

      {/* Security: Password Change & Active Sessions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <KeyRound className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Change Password</h2>
              <p className="text-xs text-slate-500">
                Updating your password revokes all other active sessions.
              </p>
            </div>
          </div>

          {passwordFeedback && (
            <div
              role={passwordFeedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs ${
                passwordFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {passwordFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{passwordFeedback.message}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
            <PasswordInput
              id="settings-current-pw"
              label="Current Password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
            <PasswordInput
              id="settings-new-pw"
              label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint="Minimum 8 characters with uppercase, lowercase, number, and symbol."
              disabled={changingPassword}
              required
            />
            <PasswordInput
              id="settings-confirm-pw"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
            <Button type="submit" variant="primary" size="md" isLoading={changingPassword}>
              Update Password
            </Button>
          </form>
        </Card>

        {/* Session Management */}
        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Monitor className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Active Sessions</h2>
              <p className="text-xs text-slate-500">
                Server-managed HttpOnly sessions currently linked to your account.
              </p>
            </div>
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {sessions.map((session) => (
              <li key={session.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {session.userAgent.slice(0, 48)}
                    </p>
                    {session.isCurrent && <Badge variant="teal">Current Session</Badge>}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    IP: {session.ipAddress} · Expires{' '}
                    {new Date(session.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                {!session.isCurrent && (
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={revokingId === session.id}
                    onClick={() => handleRevokeSession(session.id)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Notification Preferences */}
      <Card padding="lg">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <Bell className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Notification Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Control which email and appointment updates you prefer to receive.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Email Updates &amp; Security</p>
              <p className="text-xs text-slate-500">
                Receive account verification, password security, and platform summary emails.
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailPrefs}
              onChange={(e) => setEmailPrefs(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Appointment Notifications</p>
              <p className="text-xs text-slate-500">
                Receive schedule confirmations, updates, and pre-visit preparation reminders.
              </p>
            </div>
            <input
              type="checkbox"
              checked={apptPrefs}
              onChange={(e) => setApptPrefs(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Medication Reminders</p>
              <p className="text-xs text-slate-500">
                Receive scheduled alerts for your active medication reminders.
              </p>
            </div>
            <input
              type="checkbox"
              checked={medPrefs}
              onChange={(e) => setMedPrefs(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Medical Report Updates</p>
              <p className="text-xs text-slate-500">
                Get notified when AI report analysis completes or needs confirmation.
              </p>
            </div>
            <input
              type="checkbox"
              checked={reportPrefs}
              onChange={(e) => setReportPrefs(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">In-App Notification Center</p>
              <p className="text-xs text-slate-500">
                Show real-time alerts in the dashboard bell and notification center.
              </p>
            </div>
            <input
              type="checkbox"
              checked={inAppPrefs}
              onChange={(e) => setInAppPrefs(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Appointment Reminder Lead Time</p>
              <p className="text-xs text-slate-500">
                How early before an upcoming consultation we should alert you.
              </p>
            </div>
            <select
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              aria-label="Appointment reminder lead time"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>1 hour before</option>
              <option value={1440}>24 hours before</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-emerald-700">{prefsFeedback}</span>
            <Button
              variant="secondary"
              size="sm"
              isLoading={savingPrefs}
              onClick={handleSaveNotificationPrefs}
            >
              Save Preferences
            </Button>
          </div>
        </div>
      </Card>

      {/* Privacy & Account Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Shield className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Privacy &amp; Medical Data Access
            </h2>
          </div>
          <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
            <p>
              Your profile, reminders, appointments, and medical records are strictly scoped to your
              authenticated patient session on the server. No authentication tokens or medical
              documents are stored in browser localStorage.
            </p>
            <p>
              Clinicians only view information explicitly shared for scheduled care once Phase 6 and
              Phase 7 consent workflows are enabled.
            </p>
          </div>
        </Card>

        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Trash2 className="h-5 w-5 text-rose-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">Account Actions</h2>
          </div>

          {deleteFeedback && (
            <div
              role="status"
              className={`mt-4 rounded-lg border p-3 text-xs ${
                deleteFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {deleteFeedback.message}
            </div>
          )}

          {profile.deletionRequestedAt && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Account deletion request recorded on{' '}
              {new Date(profile.deletionRequestedAt).toLocaleString()}. Pending compliance &amp;
              identity review.
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              Logout
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setDeleteFeedback(null);
                setDeleteDialogOpen(true);
              }}
              className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50"
            >
              Request Account Deletion
            </Button>
          </div>
        </Card>
      </div>

      {/* Secure Account Deletion Request Modal */}
      <ConfirmationDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleConfirmDeletionRequest}
        isLoading={submittingDelete}
        title="Request Account Deletion"
        description="Account deletion is processed through a verified compliance workflow to satisfy healthcare record retention safeguards. Enter your password below to log a formal deletion request."
        confirmLabel="Submit Deletion Request"
      >
        <PasswordInput
          id="delete-confirm-password"
          label="Confirm Current Password"
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
          required
        />
        <Input
          id="delete-reason"
          label="Reason (Optional)"
          placeholder="Optional feedback"
          value={deleteReason}
          onChange={(e) => setDeleteReason(e.target.value)}
        />
      </ConfirmationDialog>
    </div>
  );
}
