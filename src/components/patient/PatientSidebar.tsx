import {
  Bell,
  BellRing,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FolderHeart,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Settings,
  Sparkles,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { BrandLogo } from '../../assets/BrandLogo';
import { cn } from '../../utils/cn';

interface PatientSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}

const PATIENT_NAV_ITEMS = [
  { label: 'Overview', to: '/patient/dashboard', icon: LayoutDashboard },
  { label: 'AI Health Assistant', to: '/patient/assistant', icon: Sparkles },
  { label: 'Find Doctors', to: '/patient/doctors', icon: Stethoscope },
  { label: 'Appointments', to: '/patient/appointments', icon: CalendarCheck },
  { label: 'Medical Records', to: '/patient/records', icon: FolderHeart },
  { label: 'Report Explainer', to: '/patient/report-explainer', icon: FileSearch },
  { label: 'Reminders', to: '/patient/reminders', icon: BellRing },
  { label: 'Notifications', to: '/patient/notifications', icon: Bell },
  { label: 'My Profile', to: '/patient/profile', icon: User },
  { label: 'Settings', to: '/patient/settings', icon: Settings },
];

export function PatientSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
  isLoggingOut,
}: PatientSidebarProps) {
  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col bg-white border-r border-slate-200">
        {/* Top brand bar */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <Link
            to="/patient/dashboard"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            className="flex items-center overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            {isCompact ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 font-display text-sm font-bold text-white">
                M
              </span>
            ) : (
              <BrandLogo variant="dark" size="sm" />
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
          aria-label="Patient portal navigation"
        >
          {PATIENT_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                title={isCompact ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isCompact && 'justify-center px-2',
                    isActive
                      ? 'bg-teal-50 text-teal-800 border border-teal-200/80'
                      : 'text-slate-600 border border-transparent hover:bg-slate-50 hover:text-slate-900'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom actions: Help & Support, Logout */}
        <div className="space-y-1 border-t border-slate-200 px-3 py-3">
          <Link
            to="/contact"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            title={isCompact ? 'Help & Support' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900',
              isCompact && 'justify-center px-2'
            )}
          >
            <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCompact && <span>Help &amp; Support</span>}
          </Link>

          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            title={isCompact ? 'Logout' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 cursor-pointer',
              isCompact && 'justify-center px-2'
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCompact && <span>{isLoggingOut ? 'Signing out...' : 'Logout'}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 transition-all duration-150 lg:block',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarBody(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation drawer">
          <div
            className="fixed inset-0 bg-navy-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
