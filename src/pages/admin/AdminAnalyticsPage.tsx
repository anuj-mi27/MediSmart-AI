import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import { AnalyticsCharts } from '../../components/admin/AnalyticsCharts';
import { DashboardStatCard } from '../../components/admin/DashboardStatCard';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { adminApi, type AdminAnalyticsResponse } from '../../services/adminApi';
import {
  formatFileSize,
  recordsApi,
  type AdminRecordsOverview,
} from '../../services/recordsApi';

export function AdminAnalyticsPage() {
  useDocumentTitle('Reports & Analytics');

  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [recordsOverview, setRecordsOverview] = useState<AdminRecordsOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [res, recRes] = await Promise.all([
        adminApi.getAnalytics(),
        recordsApi.getAdminRecordsOverview(),
      ]);
      setAnalytics(res.analytics);
      setRecordsOverview(recRes.overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform analytics.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="space-y-6">
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Platform Reports &amp; Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Live metrics computed directly from PostgreSQL records (no fabricated analytics).
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadAnalytics}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh Data
        </Button>
      </Card>

      {error ? (
        <ErrorState
          title="Could not load analytics"
          message={error}
          onRetry={loadAnalytics}
        />
      ) : isLoading || !analytics ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DashboardStatCard
              title="Total Users"
              value={analytics.totals.totalUsers}
              subtitle="All registered accounts"
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              tone="navy"
            />
            <DashboardStatCard
              title="Total Patients"
              value={analytics.totals.totalPatients}
              subtitle="Patient accounts"
              icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
              tone="teal"
            />
            <DashboardStatCard
              title="Total Doctors"
              value={analytics.totals.totalDoctors}
              subtitle="Clinician accounts"
              icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
              tone="teal"
            />
            <DashboardStatCard
              title="Verified Doctors"
              value={analytics.totals.verifiedDoctors}
              subtitle="Admin-verified clinicians"
              icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              tone="emerald"
            />
            <DashboardStatCard
              title="Pending Verifications"
              value={analytics.totals.pendingVerifications}
              subtitle="Pending + info requested"
              icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              tone="amber"
            />
            <DashboardStatCard
              title="Total Appointments"
              value={analytics.totals.totalAppointments}
              subtitle="Database appointment records"
              icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
              tone="navy"
            />
          </div>

          <AnalyticsCharts analytics={analytics} />

          {recordsOverview && (
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-5 w-5 text-teal-600" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Medical Document Storage &amp; Privacy Governance
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <Lock className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  Aggregate Metadata Only
                </span>
              </div>
              <p className="text-xs text-slate-500">{recordsOverview.privacyNotice}</p>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Active Documents</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {recordsOverview.totals.activeRecordsCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Private Storage Used</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {formatFileSize(recordsOverview.totals.totalStorageBytes)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Soft-Deleted Records</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {recordsOverview.totals.deletedRecordsCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Active Sharing Grants</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {recordsOverview.totals.activeSharingPermissionsCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Audited Record Events</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {recordsOverview.totals.auditedRecordEventsCount}
                  </p>
                </div>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
