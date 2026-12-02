import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  Clock,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import { DashboardStatCard } from '../../components/admin/DashboardStatCard';
import { VerificationStatusBadge } from '../../components/admin/StatusBadges';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { AdminLayoutOutletContext } from '../../layouts/AdminLayout';
import { adminApi, type AdminDashboardResponse } from '../../services/adminApi';

export function AdminDashboardPage() {
  useDocumentTitle('Admin Dashboard');
  const { refreshAdminShell } = useOutletContext<AdminLayoutOutletContext>();

  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (refresh = false) => {
      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);
      try {
        const data = await adminApi.getDashboard();
        setDashboard(data);
        await refreshAdminShell();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load admin dashboard.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [refreshAdminShell]
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant="navy">Platform Administration</Badge>
              <span className="text-xs font-medium text-slate-500">{todayFormatted}</span>
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Welcome back, Administrator
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Monitor registered users, review clinician credentials, and oversee platform
              activity in real time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="outline"
              size="sm"
              isLoading={isRefreshing}
              onClick={() => loadDashboard(true)}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Refresh
            </Button>
            <Button variant="primary" size="sm" to="/admin/verification">
              Review Verifications
            </Button>
          </div>
        </div>
      </section>

      {error && (
        <ErrorState
          title="Could not load admin dashboard"
          message={error}
          onRetry={() => loadDashboard(false)}
        />
      )}

      {/* 6 Real Statistics Cards */}
      <section aria-label="Platform statistics">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <LoadingSkeleton key={i} rows={1} />
            ))}
          </div>
        ) : dashboard ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DashboardStatCard
              title="Total Registered Users"
              value={dashboard.stats.totalUsers}
              subtitle="Patients, doctors & admins"
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              to="/admin/users"
              tone="navy"
            />
            <DashboardStatCard
              title="Total Patients"
              value={dashboard.stats.totalPatients}
              subtitle="Registered patient accounts"
              icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
              to="/admin/users"
              tone="teal"
            />
            <DashboardStatCard
              title="Total Doctors"
              value={dashboard.stats.totalDoctors}
              subtitle="Registered clinician profiles"
              icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
              to="/admin/doctors"
              tone="teal"
            />
            <DashboardStatCard
              title="Verified Doctors"
              value={dashboard.stats.verifiedDoctors}
              subtitle="Approved by administrators"
              icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              to="/admin/doctors"
              tone="emerald"
            />
            <DashboardStatCard
              title="Pending Doctor Verifications"
              value={dashboard.stats.pendingDoctorVerifications}
              subtitle="Awaiting credential review"
              icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              to="/admin/verification"
              tone="amber"
            />
            <DashboardStatCard
              title="Total Appointments"
              value={dashboard.stats.totalAppointments}
              subtitle="Platform appointment records"
              icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
              to="/admin/appointments"
              tone="navy"
            />
          </div>
        ) : null}
      </section>

      {/* Queue & Audit Activity Preview */}
      {dashboard && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Pending Verification Queue
              </h2>
              <Link
                to="/admin/verification"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <span>Open Queue</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {dashboard.pendingVerificationQueue.length === 0 ? (
              <EmptyState
                title="No doctors awaiting review"
                description="All registered clinicians have been reviewed."
                icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              />
            ) : (
              <div className="space-y-3">
                {dashboard.pendingVerificationQueue.map((item) => (
                  <Card
                    key={item.doctorUserId}
                    hoverable
                    padding="md"
                    className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {item.fullName}
                        </h3>
                        <VerificationStatusBadge status={item.verificationStatus} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {item.specialization} · {item.qualification} · Reg #{' '}
                        <span className="font-mono">{item.medicalRegistrationNumber}</span>
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      to={`/admin/verification?doctorId=${encodeURIComponent(item.doctorUserId)}`}
                      className="shrink-0"
                    >
                      Review
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Recent Platform Activity
              </h2>
              <Link
                to="/admin/activity"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <span>View Audit Logs</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {dashboard.recentActivity.length === 0 ? (
              <EmptyState
                title="No recent activity logged"
                description="Audit events appear here automatically."
                icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              />
            ) : (
              <Card padding="none">
                <ul className="divide-y divide-slate-100">
                  {dashboard.recentActivity.map((event) => (
                    <li key={event.id} className="px-4 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {event.action}
                        </span>
                        <Badge variant="neutral">{event.eventType}</Badge>
                      </div>
                      <p className="mt-1 text-slate-500">
                        Actor: {event.actorName}
                        {event.targetName ? ` → Target: ${event.targetName}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(event.timestamp).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
