import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  Clock,
  UserCheck,
  Users,
} from 'lucide-react';
import { DoctorDashboardCard } from '../../components/doctor/DoctorDashboardCard';
import { ProfileCompletionCard } from '../../components/doctor/ProfileCompletionCard';
import {
  VERIFICATION_STATUS_META,
  VerificationStatusCard,
} from '../../components/doctor/VerificationStatusCard';
import { NotificationPanel } from '../../components/patient/NotificationPanel';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { DoctorLayoutOutletContext } from '../../layouts/DoctorLayout';
import { doctorApi, type DoctorDashboardResponse } from '../../services/doctorApi';

function formatDoctorDisplayName(fullName: string): string {
  const trimmed = fullName.trim();
  return /^Dr\.?\s+/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

export function DoctorDashboardPage() {
  useDocumentTitle('Doctor Dashboard');
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    notifications,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    refreshDoctorShell,
  } = useOutletContext<DoctorLayoutOutletContext>();

  const [dashboard, setDashboard] = useState<DoctorDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await doctorApi.getDashboard();
      setDashboard(data);
      await refreshDoctorShell();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load doctor dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [refreshDoctorShell]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const displayName = formatDoctorDisplayName(
    dashboard?.profile.fullName ?? user?.fullName ?? 'Clinician'
  );
  const verificationMeta = dashboard
    ? VERIFICATION_STATUS_META[dashboard.profile.verificationStatus]
    : null;
  const VerificationIcon = verificationMeta?.icon;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant="navy">Clinician Portal</Badge>
              {verificationMeta && VerificationIcon && (
                <Badge variant={verificationMeta.variant}>
                  <VerificationIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{verificationMeta.label}</span>
                </Badge>
              )}
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Welcome back, {displayName}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 sm:text-base">
              {dashboard?.profile.specialization
                ? `${dashboard.profile.specialization} · Manage your credentials, availability, and consultations.`
                : 'Manage your clinical credentials, schedule, and account status.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" to="/doctor/verification">
              Verification Status
            </Button>
            <Button variant="primary" size="sm" to="/doctor/profile">
              Edit Profile
            </Button>
          </div>
        </div>
      </section>

      {error && (
        <ErrorState title="Could not load doctor dashboard" message={error} onRetry={loadDashboard} />
      )}

      {/* Summary Cards */}
      <section aria-label="Doctor summary metrics">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <LoadingSkeleton key={i} rows={1} />
            ))}
          </div>
        ) : dashboard ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DoctorDashboardCard
              title="Today's Appointments"
              value={dashboard.summary.todayAppointmentsCount}
              subtitle={
                dashboard.profile.verificationStatus === 'VERIFIED'
                  ? 'Scheduled for today'
                  : 'Available after verification'
              }
              icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              to="/doctor/appointments"
              tone="teal"
            />
            <DoctorDashboardCard
              title="Upcoming Appointments"
              value={dashboard.summary.upcomingAppointmentsCount}
              subtitle={
                dashboard.profile.verificationStatus === 'VERIFIED'
                  ? 'Phase 6 booking integration'
                  : 'Verification required'
              }
              icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
              to="/doctor/appointments"
              tone="navy"
            />
            <DoctorDashboardCard
              title="Authorized Patients"
              value={dashboard.summary.authorizedPatientCount}
              subtitle={
                dashboard.profile.verificationStatus === 'VERIFIED'
                  ? 'Consent & visit scoped'
                  : 'Verification required'
              }
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              to="/doctor/patients"
              tone="emerald"
            />
            <DoctorDashboardCard
              title="Profile Completion"
              value={`${dashboard.summary.profileCompletionPercentage}%`}
              subtitle={`${dashboard.profile.profileCompletion.completedCount} of ${dashboard.profile.profileCompletion.totalCount} items complete`}
              icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
              to="/doctor/profile"
              tone="slate"
            />
          </div>
        ) : null}
      </section>

      {/* Verification Status & Profile Completion */}
      {dashboard && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <VerificationStatusCard
            status={dashboard.profile.verificationStatus}
            message={dashboard.profile.verificationMessage}
            notes={dashboard.profile.verificationNotes}
            submittedAt={dashboard.profile.submittedAt}
            compact
          />
          <ProfileCompletionCard completion={dashboard.profile.profileCompletion} />
        </div>
      )}

      {/* Main Content Grid: Appointments & Schedule Preview | Notifications */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Appointment Preview */}
          <section aria-label="Appointment preview">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Appointment Preview
              </h2>
              <Link
                to="/doctor/appointments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <span>Open Appointments</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : dashboard && dashboard.upcomingAppointments.length > 0 ? (
              <div className="space-y-3">
                {dashboard.upcomingAppointments.map((apt) => (
                  <Card key={apt.id} padding="md" className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-display text-sm font-bold text-slate-900">
                        {apt.patientName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(apt.appointmentDate).toLocaleDateString()} · {apt.timeLabel} ·{' '}
                        {apt.mode}
                      </p>
                    </div>
                    <Badge variant="teal">{apt.status}</Badge>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                title={
                  dashboard?.profile.verificationStatus === 'VERIFIED'
                    ? 'No upcoming appointments'
                    : 'Appointments locked pending verification'
                }
                description={
                  dashboard?.profile.verificationStatus === 'VERIFIED'
                    ? 'Scheduled patient consultations will appear here once Phase 6 booking is active.'
                    : 'Your clinician account must be verified by an administrator in Phase 5 before accepting or viewing appointments.'
                }
                icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
                actionLabel="View Appointments Module"
                onAction={() => navigate('/doctor/appointments')}
              />
            )}
          </section>

          {/* Schedule Preview */}
          <section aria-label="Schedule preview">
            <Card padding="md" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Availability Schedule
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Preview your weekly consultation calendar interface (saved schedules launch in
                    Phase 6).
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                to="/doctor/availability"
                className="shrink-0 whitespace-nowrap"
              >
                Manage Availability
              </Button>
            </Card>
          </section>
        </div>

        {/* Notifications Preview */}
        <div className="lg:col-span-5">
          <NotificationPanel
            notifications={notifications}
            onMarkRead={handleMarkNotificationRead}
            onMarkAllRead={handleMarkAllNotificationsRead}
          />
        </div>
      </div>
    </div>
  );
}
