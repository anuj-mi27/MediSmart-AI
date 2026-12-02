import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AdminHeader } from '../components/admin/AdminHeader';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { useAuth } from '../context/AuthContext';
import { adminApi, type AdminNotificationItem } from '../services/adminApi';

export interface AdminLayoutOutletContext {
  notifications: AdminNotificationItem[];
  refreshAdminShell: () => Promise<void>;
  handleMarkNotificationRead: (id: string) => Promise<void>;
  handleMarkAllNotificationsRead: () => Promise<void>;
}

const ROUTE_TITLES: Record<string, string> = {
  '/admin/dashboard': 'Admin Overview',
  '/admin/users': 'User Management',
  '/admin/doctors': 'Doctor Management',
  '/admin/verification': 'Doctor Verification',
  '/admin/appointments': 'Appointment Oversight',
  '/admin/analytics': 'Reports & Analytics',
  '/admin/activity': 'Platform Activity & Audit Logs',
  '/admin/notifications': 'Admin Notifications',
  '/admin/settings': 'Admin Settings',
};

export function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Admin Portal';

  const refreshAdminShell = useCallback(async () => {
    try {
      const res = await adminApi.getNotifications();
      setNotifications(res.notifications);
    } catch {
      // Page-level views handle detailed error states
    }
  }, []);

  useEffect(() => {
    void refreshAdminShell();
  }, [refreshAdminShell]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const handleMarkNotificationRead = useCallback(async (id: string) => {
    await adminApi.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
  }, []);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    await adminApi.markAllNotificationsRead();
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (!user) return null;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <AdminSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          pageTitle={pageTitle}
          user={user}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-7xl">
            <Outlet
              context={
                {
                  notifications,
                  refreshAdminShell,
                  handleMarkNotificationRead,
                  handleMarkAllNotificationsRead,
                } satisfies AdminLayoutOutletContext
              }
            />
          </div>
        </main>
      </div>
    </div>
  );
}
