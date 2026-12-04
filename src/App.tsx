import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { DoctorLayout } from './layouts/DoctorLayout';
import { MainLayout } from './layouts/MainLayout';
import { PatientLayout } from './layouts/PatientLayout';
import { AboutPage } from './pages/AboutPage';
import { AdminActivityPage } from './pages/admin/AdminActivityPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminAppointmentsPage } from './pages/admin/AdminAppointmentsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDoctorsPage } from './pages/admin/AdminDoctorsPage';
import { AdminNotificationsPage } from './pages/admin/AdminNotificationsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminVerificationPage } from './pages/admin/AdminVerificationPage';
import { AuthErrorPage } from './pages/AuthErrorPage';
import { AuthSuccessPage } from './pages/AuthSuccessPage';
import { ContactPage } from './pages/ContactPage';
import { DoctorsPage } from './pages/DoctorsPage';
import { DoctorAppointmentsPage } from './pages/doctor/DoctorAppointmentsPage';
import { DoctorAvailabilityPage } from './pages/doctor/DoctorAvailabilityPage';
import { DoctorConsultationsPage } from './pages/doctor/DoctorConsultationsPage';
import { DoctorDashboardPage } from './pages/doctor/DoctorDashboardPage';
import { DoctorNotificationsPage } from './pages/doctor/DoctorNotificationsPage';
import { DoctorPatientsPage } from './pages/doctor/DoctorPatientsPage';
import { DoctorProfilePage } from './pages/doctor/DoctorProfilePage';
import { DoctorReportsPage } from './pages/doctor/DoctorReportsPage';
import { DoctorSettingsPage } from './pages/doctor/DoctorSettingsPage';
import { DoctorVerificationPage } from './pages/doctor/DoctorVerificationPage';
import { ErrorPage } from './pages/ErrorPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PatientAppointmentsPage } from './pages/patient/PatientAppointmentsPage';
import { PatientAssistantPage } from './pages/patient/PatientAssistantPage';
import { PatientDashboardPage } from './pages/patient/PatientDashboardPage';
import { PatientDoctorBookingPage } from './pages/patient/PatientDoctorBookingPage';
import { PatientDoctorsPage } from './pages/patient/PatientDoctorsPage';
import { PatientProfilePage } from './pages/patient/PatientProfilePage';
import { PatientNotificationsPage } from './pages/patient/PatientNotificationsPage';
import { PatientRecordsPage } from './pages/patient/PatientRecordsPage';
import { PatientRemindersPage } from './pages/patient/PatientRemindersPage';
import { PatientReportExplainerPage } from './pages/patient/PatientReportExplainerPage';
import { PatientSettingsPage } from './pages/patient/PatientSettingsPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ServicesPage } from './pages/ServicesPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { VerifyPendingPage } from './pages/VerifyPendingPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/doctors" element={<DoctorsPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/error" element={<ErrorPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/register/patient" element={<RegisterPage defaultRole="patient" />} />
              <Route path="/register/doctor" element={<RegisterPage defaultRole="doctor" />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/verify-pending" element={<VerifyPendingPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/auth-success"
                element={
                  <ProtectedRoute>
                    <AuthSuccessPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/auth-error" element={<AuthErrorPage />} />
            </Route>

            {/* Protected Patient Dashboard Routes */}
            <Route
              path="/patient"
              element={
                <ProtectedRoute requireVerified allowedRoles={['PATIENT']}>
                  <PatientLayout />
                </ProtectedRoute>
              }
            >
              <Route path="dashboard" element={<PatientDashboardPage />} />
              <Route path="assistant" element={<PatientAssistantPage />} />
              <Route path="doctors" element={<PatientDoctorsPage />} />
              <Route path="doctors/:id" element={<PatientDoctorBookingPage />} />
              <Route path="appointments" element={<PatientAppointmentsPage />} />
              <Route path="records" element={<PatientRecordsPage />} />
              <Route path="report-explainer" element={<PatientReportExplainerPage />} />
              <Route path="reminders" element={<PatientRemindersPage />} />
              <Route path="notifications" element={<PatientNotificationsPage />} />
              <Route path="profile" element={<PatientProfilePage />} />
              <Route path="settings" element={<PatientSettingsPage />} />
            </Route>

            {/* Protected Doctor Dashboard Routes */}
            <Route
              path="/doctor"
              element={
                <ProtectedRoute requireVerified allowedRoles={['DOCTOR']}>
                  <DoctorLayout />
                </ProtectedRoute>
              }
            >
              <Route path="dashboard" element={<DoctorDashboardPage />} />
              <Route path="appointments" element={<DoctorAppointmentsPage />} />
              <Route path="availability" element={<DoctorAvailabilityPage />} />
              <Route path="patients" element={<DoctorPatientsPage />} />
              <Route path="reports" element={<DoctorReportsPage />} />
              <Route path="consultations" element={<DoctorConsultationsPage />} />
              <Route path="profile" element={<DoctorProfilePage />} />
              <Route path="verification" element={<DoctorVerificationPage />} />
              <Route path="notifications" element={<DoctorNotificationsPage />} />
              <Route path="settings" element={<DoctorSettingsPage />} />
            </Route>

            {/* Protected Admin Portal Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireVerified allowedRoles={['ADMIN']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="doctors" element={<AdminDoctorsPage />} />
              <Route path="verification" element={<AdminVerificationPage />} />
              <Route path="appointments" element={<AdminAppointmentsPage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
              <Route path="activity" element={<AdminActivityPage />} />
              <Route path="notifications" element={<AdminNotificationsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
