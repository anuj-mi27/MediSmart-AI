import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronDown, ExternalLink, LogOut, Menu, Settings, ShieldCheck, User } from 'lucide-react';
import type { AuthUser } from '../../services/authApi';
import type { DoctorNotificationItem } from '../../services/doctorApi';
import { NotificationPanel } from '../patient/NotificationPanel';
import { Badge } from '../ui/Badge';

interface DoctorHeaderProps {
  pageTitle: string;
  user: AuthUser;
  profileCompletionPercentage: number | null;
  notifications: DoctorNotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onDeleteNotification?: (id: string) => void;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

export function DoctorHeader({
  pageTitle,
  user,
  profileCompletionPercentage,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onOpenMobileMenu,
  onLogout,
}: DoctorHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const initials = user.fullName
    .replace(/^Dr\.?\s+/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open doctor navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Doctor Portal
            </p>
            <h1 className="truncate font-display text-lg font-bold text-slate-900">{pageTitle}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {profileCompletionPercentage !== null && (
            <Link
              to="/doctor/profile"
              className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/50 sm:inline-flex"
            >
              <span>Profile</span>
              <Badge variant={profileCompletionPercentage === 100 ? 'emerald' : 'teal'}>
                {profileCompletionPercentage}%
              </Badge>
            </Link>
          )}

          {/* Notifications Dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={notifOpen}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 z-50 mt-2 w-[360px] max-w-[calc(100vw-2rem)]">
                <NotificationPanel
                  notifications={notifications.slice(0, 6)}
                  onMarkRead={onMarkNotificationRead}
                  onMarkAllRead={onMarkAllNotificationsRead}
                  onDelete={onDeleteNotification}
                  showReadFilter={false}
                />
                <Link
                  to="/doctor/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="mt-1.5 block rounded-lg border border-slate-200 bg-white py-2 text-center text-xs font-semibold text-teal-700 shadow-xs hover:bg-slate-50"
                >
                  Open full Notification Center →
                </Link>
              </div>
            )}
          </div>

          {/* Doctor Avatar & Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={menuOpen}
              aria-label="Open doctor account menu"
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-navy-900 font-display text-xs font-bold text-white">
                {initials || 'DR'}
              </span>
              <span className="hidden text-xs font-semibold text-slate-700 sm:inline">
                {user.fullName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                <div className="border-b border-slate-100 px-4 py-2.5">
                  <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>

                <div className="py-1">
                  <Link
                    to="/doctor/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    to="/doctor/verification"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>Verification Status</span>
                  </Link>
                  <Link
                    to="/doctor/settings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>Settings</span>
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>Public Website</span>
                  </Link>
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
