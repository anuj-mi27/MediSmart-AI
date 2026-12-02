import { Bell, Calendar, CheckCheck, Info, ShieldCheck, User } from 'lucide-react';
import type { NotificationType, PatientNotification } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/StateFeedback';

interface NotificationPanelProps {
  notifications: PatientNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  isLoading?: boolean;
}

const TYPE_META: Record<NotificationType, { label: string; icon: typeof Bell; tone: string }> = {
  APPOINTMENT: {
    label: 'Appointment',
    icon: Calendar,
    tone: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  VERIFICATION: {
    label: 'Verification',
    icon: ShieldCheck,
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  ACCOUNT: {
    label: 'Account',
    icon: User,
    tone: 'border-slate-200 bg-slate-100 text-navy-900',
  },
  GENERAL: {
    label: 'General',
    icon: Info,
    tone: 'border-slate-200 bg-slate-50 text-slate-600',
  },
};

export function NotificationPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  isLoading = false,
}: NotificationPanelProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-bold text-slate-900">Notifications</h2>
          {unreadCount > 0 && <Badge variant="teal">{unreadCount} unread</Badge>}
        </div>
        {unreadCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onMarkAllRead}
            disabled={isLoading}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            className="h-7 px-2.5 text-xs"
          >
            Mark all read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="No notifications yet"
            description="Account, verification, and appointment updates will appear here when available."
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            className="py-8"
          />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {notifications.map((item) => {
            const meta = TYPE_META[item.type];
            const Icon = meta.icon;
            return (
              <li
                key={item.id}
                className={`flex items-start justify-between gap-3 px-5 py-4 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-teal-50/35'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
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
                    <p className="mt-1 text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!item.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(item.id)}
                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
