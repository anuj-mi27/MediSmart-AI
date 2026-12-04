import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { PatientHeader } from '../components/patient/PatientHeader';
import { PatientSidebar } from '../components/patient/PatientSidebar';
import { useAuth } from '../context/AuthContext';
import { patientApi, type PatientNotification } from '../services/patientApi';

export interface PatientLayoutOutletContext {
  notifications: PatientNotification[];
  refreshNotifications: () => Promise<void>;
  handleMarkNotificationRead: (id: string) => Promise<void>;
  handleMarkAllNotificationsRead: () => Promise<void>;
  handleDeleteNotification: (id: string) => Promise<void>;
}

const ROUTE_TITLES: Record<string, string> = {
  '/patient/dashboard': 'Dashboard Overview',
  '/patient/assistant': 'AI Health Assistant',
  '/patient/doctors': 'Find Doctors',
  '/patient/appointments': 'Appointments',
  '/patient/records': 'Medical Records',
  '/patient/report-explainer': 'Report Explainer',
  '/patient/reminders': 'Health Reminders',
  '/patient/notifications': 'Notifications',
  '/patient/profile': 'My Profile',
  '/patient/settings': 'Account Settings',
};

export function PatientLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [notifications, setNotifications] = useState<PatientNotification[]>([]);

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Patient Dashboard';

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await patientApi.getNotifications();
      setNotifications(res.notifications);
    } catch {
      // Handled per-page where needed; header stays resilient
    }
  }, []);

  useEffect(() => {
    void refreshNotifications();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications();
      }
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [refreshNotifications]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const handleMarkNotificationRead = useCallback(async (id: string) => {
    await patientApi.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
  }, []);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    await patientApi.markAllNotificationsRead();
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }, []);

  const handleDeleteNotification = useCallback(async (id: string) => {
    await patientApi.deleteNotification(id);
    setNotifications((prev) => prev.filter((item) => item.id !== id));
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
      <PatientSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <PatientHeader
          pageTitle={pageTitle}
          user={user}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onDeleteNotification={handleDeleteNotification}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">
            <Outlet
              context={
                {
                  notifications,
                  refreshNotifications,
                  handleMarkNotificationRead,
                  handleMarkAllNotificationsRead,
                  handleDeleteNotification,
                } satisfies PatientLayoutOutletContext
              }
            />
          </div>
        </main>
      </div>
    </div>
  );
}
