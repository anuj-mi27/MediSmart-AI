import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { NotificationPanel } from '../../components/patient/NotificationPanel';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { PatientLayoutOutletContext } from '../../layouts/PatientLayout';
import type { NotificationType } from '../../services/patientApi';
import { cn } from '../../utils/cn';

const CATEGORY_FILTERS: Array<{ label: string; value: NotificationType | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Appointments', value: 'APPOINTMENT' },
  { label: 'Medication', value: 'MEDICATION' },
  { label: 'Reports', value: 'REPORT' },
  { label: 'Account', value: 'ACCOUNT' },
  { label: 'General', value: 'GENERAL' },
];

export function PatientNotificationsPage() {
  useDocumentTitle('Notifications');
  const {
    notifications,
    refreshNotifications,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    handleDeleteNotification,
  } = useOutletContext<PatientLayoutOutletContext>();

  const [filter, setFilter] = useState<NotificationType | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setIsLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered =
    filter === 'ALL' ? notifications : notifications.filter((n) => n.type === filter);

  return (
    <div className="space-y-6">
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Notification Center</h2>
          <p className="text-xs text-slate-500">
            Stay updated on appointments, medication reminders, and medical report analyses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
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
