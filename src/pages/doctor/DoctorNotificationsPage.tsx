import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { NotificationPanel } from '../../components/patient/NotificationPanel';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { DoctorLayoutOutletContext } from '../../layouts/DoctorLayout';
import type { NotificationType } from '../../services/patientApi';
import { cn } from '../../utils/cn';

const CATEGORY_FILTERS: Array<{ label: string; value: NotificationType | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Appointment', value: 'APPOINTMENT' },
  { label: 'Reports', value: 'REPORT' },
  { label: 'Verification', value: 'VERIFICATION' },
  { label: 'Account', value: 'ACCOUNT' },
  { label: 'General', value: 'GENERAL' },
];

export function DoctorNotificationsPage() {
  useDocumentTitle('Doctor Notifications');
  const {
    notifications,
    refreshDoctorShell,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    handleDeleteNotification,
  } = useOutletContext<DoctorLayoutOutletContext>();

  const [filter, setFilter] = useState<NotificationType | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await refreshDoctorShell();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setIsLoading(false);
    }
  }, [refreshDoctorShell]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered =
    filter === 'ALL' ? notifications : notifications.filter((n) => n.type === filter);

  return (
    <div className="space-y-6">
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Doctor Notifications</h2>
          <p className="text-xs text-slate-500">
            Real credential verification, account, and appointment updates.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setFilter(cat.value)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                filter === cat.value
                  ? 'bg-teal-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </Card>

      {error ? (
        <ErrorState title="Could not load notifications" message={error} onRetry={load} />
      ) : isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <NotificationPanel
          notifications={filtered}
          onMarkRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onDelete={handleDeleteNotification}
        />
      )}
    </div>
  );
}
