import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { DoctorHeader } from '../components/doctor/DoctorHeader';
import { DoctorSidebar } from '../components/doctor/DoctorSidebar';
import { useAuth } from '../context/AuthContext';
import { doctorApi, type DoctorNotificationItem } from '../services/doctorApi';

export interface DoctorLayoutOutletContext {
  notifications: DoctorNotificationItem[];
  profileCompletionPercentage: number | null;
  setProfileCompletionPercentage: (pct: number) => void;
  refreshDoctorShell: () => Promise<void>;
  handleMarkNotificationRead: (id: string) => Promise<void>;
  handleMarkAllNotificationsRead: () => Promise<void>;
  handleDeleteNotification: (id: string) => Promise<void>;
}

const ROUTE_TITLES: Record<string, string> = {
  '/doctor/dashboard': 'Doctor Overview',
  '/doctor/appointments': 'Appointments',
  '/doctor/availability': 'Availability Schedule',
  '/doctor/patients': 'Authorized Patients',
  '/doctor/consultations': 'Consultation Notes',
  '/doctor/profile': 'My Profile',
  '/doctor/verification': 'Credential Verification',
  '/doctor/notifications': 'Notifications',
  '/doctor/settings': 'Account Settings',
};

export function DoctorLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [notifications, setNotifications] = useState<DoctorNotificationItem[]>([]);
  const [profileCompletionPercentage, setProfileCompletionPercentage] = useState<number | null>(
    null
  );

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Doctor Portal';

  const refreshDoctorShell = useCallback(async () => {
    try {
      const [notifRes, profileRes] = await Promise.all([
        doctorApi.getNotifications(),
        doctorApi.getProfile(),
      ]);
      setNotifications(notifRes.notifications);
      setProfileCompletionPercentage(profileRes.profile.profileCompletion.percentage);
    } catch {
      // Page-level views handle detailed error states
    }
  }, []);

  useEffect(() => {
    void refreshDoctorShell();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshDoctorShell();
      }
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [refreshDoctorShell]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const handleMarkNotificationRead = useCallback(async (id: string) => {
    await doctorApi.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
  }, []);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    await doctorApi.markAllNotificationsRead();
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }, []);

  const handleDeleteNotification = useCallback(async (id: string) => {
    await doctorApi.deleteNotification(id);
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
      <DoctorSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DoctorHeader
          pageTitle={pageTitle}
          user={user}
          profileCompletionPercentage={profileCompletionPercentage}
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
                  profileCompletionPercentage,
                  setProfileCompletionPercentage,
                  refreshDoctorShell,
                  handleMarkNotificationRead,
                  handleMarkAllNotificationsRead,
                  handleDeleteNotification,
                } satisfies DoctorLayoutOutletContext
              }
            />
          </div>
        </main>
      </div>
    </div>
  );
}
