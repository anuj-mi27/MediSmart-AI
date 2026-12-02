import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  KeyRound,
  Lock,
  Monitor,
  Save,
  Shield,
} from 'lucide-react';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { adminApi, type AdminSettingsData } from '../../services/adminApi';
import { ApiRequestError } from '../../services/authApi';

export function AdminSettingsPage() {
  useDocumentTitle('Admin Settings');
  const { refreshSession } = useAuth();

  const [settings, setSettings] = useState<AdminSettingsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [securityAlerts, setSecurityAlerts] = useState(true);
  const [compactTables, setCompactTables] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await adminApi.getSettings();
      setSettings(res.settings);
      setFullName(res.settings.account.fullName);
      setDepartment(res.settings.account.department);
      setEmailNotifications(res.settings.preferences.emailNotificationsEnabled);
      setSecurityAlerts(res.settings.preferences.securityAlertsEnabled);
      setCompactTables(res.settings.preferences.compactTables);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load admin settings.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    setFieldErrors({});
    setSavingSettings(true);
    try {
      const res = await adminApi.updateSettings({
        fullName: fullName.trim(),
        department: department.trim(),
        emailNotificationsEnabled: emailNotifications,
        securityAlertsEnabled: securityAlerts,
        compactTables,
      });
      setSettings(res.settings);
      setSettingsFeedback({ type: 'success', message: res.message });
      await refreshSession();
    } catch (err) {
      if (err instanceof ApiRequestError && err.details) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(err.details)) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setFieldErrors(mapped);
      }
      setSettingsFeedback({
        type: 'error',
        message: err instanceof ApiRequestError ? err.message : 'Unable to update settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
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
      const res = await adminApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setPasswordFeedback({ type: 'success', message: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await loadSettings();
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        message: err instanceof ApiRequestError ? err.message : 'Unable to update password.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      await adminApi.revokeSession(sessionId);
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              sessions: prev.sessions.filter((s) => s.id !== sessionId),
            }
          : prev
      );
    } finally {
      setRevokingId(null);
    }
  };

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (loadError || !settings) {
    return (
      <ErrorState
        title="Unable to load admin settings"
        message={loadError ?? 'Settings unavailable.'}
        onRetry={loadSettings}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Account & Platform Preferences */}
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Administrator Account &amp; Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Manage administrator profile details and dashboard preferences.
              </p>
            </div>
          </div>
          <Badge variant="navy">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Role Locked: {settings.account.role}
          </Badge>
        </div>

        {settingsFeedback && (
          <div
            role={settingsFeedback.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs ${
              settingsFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {settingsFeedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{settingsFeedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="admin-fullname"
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName}
              disabled={savingSettings}
              required
            />
            <Input
              id="admin-email"
              label="Email Address"
              value={settings.account.email}
              disabled
              hint="Administrator email is read-only."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="admin-department"
              label="Operations Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              error={fieldErrors.department}
              disabled={savingSettings}
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Assigned Role</label>
              <div className="flex h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600">
                <span className="font-medium">{settings.account.role}</span>
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-400">
                Role transitions and privilege changes are prohibited here.
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Bell className="h-4 w-4 text-teal-600" aria-hidden="true" />
              <span>Notification &amp; Dashboard Preferences</span>
            </div>

            <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Doctor Verification Email Alerts
                </p>
                <p className="text-xs text-slate-500">
                  Receive notifications when new clinicians register or resubmit credentials.
                </p>
              </div>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">Security Audit Alerts</p>
                <p className="text-xs text-slate-500">
                  Highlight high-priority account suspensions and credential actions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={securityAlerts}
                onChange={(e) => setSecurityAlerts(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <label className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">Compact Table Density</p>
                <p className="text-xs text-slate-500">
                  Prefer condensed spacing in user and audit log tables.
                </p>
              </div>
              <input
                type="checkbox"
                checked={compactTables}
                onChange={(e) => setCompactTables(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              isLoading={savingSettings}
              leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              Save Admin Settings
            </Button>
          </div>
        </form>
      </Card>

      {/* Security: Password Change & Active Sessions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <KeyRound className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Change Password</h2>
              <p className="text-xs text-slate-500">
                Revokes all other active administrator sessions on update.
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
              <span>{passwordFeedback.message}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <PasswordInput
              id="admin-current-pw"
              label="Current Password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
            <PasswordInput
              id="admin-new-pw"
              label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
            <PasswordInput
              id="admin-confirm-pw"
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

        <Card padding="lg">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Monitor className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Administrator Sessions
              </h2>
              <p className="text-xs text-slate-500">
                Server-managed HttpOnly sessions currently signed in.
              </p>
            </div>
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {settings.sessions.map((session) => (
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
    </div>
  );
}
