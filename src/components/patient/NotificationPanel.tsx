import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  FileText,
  Info,
  Pill,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { NotificationType, PatientNotification } from '../../services/patientApi';
import { EmptyState } from '../ui/StateFeedback';

interface NotificationPanelProps {
  notifications: PatientNotification[];
  onMarkRead: (id: string) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  showReadFilter?: boolean;
  isLoading?: boolean;
}

const TYPE_META: Record<
  NotificationType,
  { label: string; icon: typeof Bell; tone: string }
> = {
  APPOINTMENT: {
    label: 'Appointment',
    icon: CalendarClock,
    tone: 'bg-teal-50 text-teal-700 border-teal-100',
  },
  MEDICATION: {
    label: 'Medication',
    icon: Pill,
    tone: 'bg-purple-50 text-purple-700 border-purple-100',
  },
  REPORT: {
    label: 'Medical Report',
    icon: FileText,
    tone: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  },
  VERIFICATION: {
    label: 'Verification',
    icon: ShieldCheck,
    tone: 'bg-blue-50 text-blue-700 border-blue-100',
  },
  ACCOUNT: {
    label: 'Account',
    icon: Info,
    tone: 'bg-amber-50 text-amber-700 border-amber-100',
  },
  GENERAL: {
    label: 'General',
    icon: Bell,
    tone: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export function NotificationPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  showReadFilter = true,
  isLoading,
}: NotificationPanelProps) {
  const navigate = useNavigate();
  const [readFilter, setReadFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const visibleNotifications = useMemo(() => {
    if (readFilter === 'UNREAD') return notifications.filter((n) => !n.isRead);
    if (readFilter === 'READ') return notifications.filter((n) => n.isRead);
    return notifications;
  }, [notifications, readFilter]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
          {unreadCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              {unreadCount} new
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {showReadFilter && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['ALL', 'UNREAD', 'READ'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setReadFilter(tab)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                    readFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'UNREAD' ? 'Unread' : 'Read'}
                </button>
              ))}
            </div>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3 p-5">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : visibleNotifications.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title={readFilter === 'ALL' ? 'No notifications yet' : `No ${readFilter.toLowerCase()} notifications`}
            description="Updates about your appointments, medications, and medical reports will appear here."
          />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visibleNotifications.map((item) => {
            const meta = TYPE_META[item.type] ?? TYPE_META.GENERAL;
            const Icon = meta.icon;

            return (
              <li
                key={item.id}
                className={`flex items-start justify-between gap-3 px-5 py-3.5 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-teal-50/35'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.tone}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      {!item.isRead && (
                        <span
                          className="h-2 w-2 rounded-full bg-teal-600"
                          aria-label="Unread notification"
                        />
                      )}
                      <span className="text-[11px] font-medium text-slate-400">{meta.label}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.message}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <span className="text-[11px] text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                      {item.actionUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!item.isRead) {
                              void onMarkRead(item.id);
                            }
                            navigate(item.actionUrl!);
                          }}
                          className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          Open details →
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label="Delete notification"
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
