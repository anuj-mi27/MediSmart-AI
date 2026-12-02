import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  CalendarCheck,
  FileUp,
  FolderHeart,
  Info,
  Plus,
  Sparkles,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { AppointmentCard } from '../../components/patient/AppointmentCard';
import { DashboardSummaryCard } from '../../components/patient/DashboardSummaryCard';
import { MedicalRecordCard } from '../../components/patient/MedicalRecordCard';
import { NotificationPanel } from '../../components/patient/NotificationPanel';
import { ReminderCard } from '../../components/patient/ReminderCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { PatientLayoutOutletContext } from '../../layouts/PatientLayout';
import {
  patientApi,
  type PatientAppointment,
  type PatientDashboardResponse,
  type PatientMedicalRecord,
} from '../../services/patientApi';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const QUICK_ACTIONS = [
  {
    label: 'Find a Doctor',
    description: 'Browse specialties & clinicians',
    to: '/patient/doctors',
    icon: Stethoscope,
  },
  {
    label: 'Book Appointment',
    description: 'View schedule & upcoming visits',
    to: '/patient/appointments',
    icon: CalendarCheck,
  },
  {
    label: 'Upload Medical Report',
    description: 'Records & report explainer',
    to: '/patient/records',
    icon: FileUp,
  },
  {
    label: 'Ask AI Health Assistant',
    description: 'Prepare questions & terms',
    to: '/patient/assistant',
    icon: Sparkles,
  },
];

export function PatientDashboardPage() {
  useDocumentTitle('Patient Dashboard');
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    notifications,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
    refreshNotifications,
  } = useOutletContext<PatientLayoutOutletContext>();

  const [dashboard, setDashboard] = useState<PatientDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<PatientAppointment | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<PatientMedicalRecord | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await patientApi.getDashboard();
      setDashboard(data);
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard overview.');
    } finally {
      setIsLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const greetingName = dashboard?.profile.fullName ?? user?.fullName ?? 'Patient';

  return (
    <div className="space-y-8">
      {/* Personalized Welcome */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge variant="teal" className="mb-2.5">
              Patient Workspace · Phase 3
            </Badge>
            <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {getGreeting()}, {greetingName}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 sm:text-base">
              Your healthcare journey, organized in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" to="/patient/profile">
              Complete Profile
            </Button>
            <Button variant="primary" size="sm" to="/patient/doctors">
              Find Doctors
            </Button>
          </div>
        </div>
      </section>

      {error && <ErrorState title="Could not load dashboard" message={error} onRetry={loadDashboard} />}

      {/* Summary Cards */}
      <section aria-label="Account summary metrics">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((idx) => (
              <LoadingSkeleton key={idx} rows={1} />
            ))}
          </div>
        ) : dashboard ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardSummaryCard
              title="Upcoming Appointments"
              value={dashboard.summary.upcomingAppointmentsCount}
              subtitle={
                dashboard.summary.upcomingAppointmentsCount === 0
                  ? 'No scheduled visits yet'
                  : 'Scheduled consultations'
              }
              icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
              to="/patient/appointments"
              tone="teal"
            />
            <DashboardSummaryCard
              title="Medical Records"
              value={dashboard.summary.medicalRecordsCount}
              subtitle={
                dashboard.summary.medicalRecordsCount === 0
                  ? 'Ready for Phase 7 uploads'
                  : 'Stored health documents'
              }
              icon={<FolderHeart className="h-5 w-5" aria-hidden="true" />}
              to="/patient/records"
              tone="navy"
            />
            <DashboardSummaryCard
              title="Health Reminders"
              value={dashboard.summary.activeRemindersCount}
              subtitle={
                dashboard.summary.activeRemindersCount === 0
                  ? 'Add personal reminders'
                  : 'Active reminders'
              }
              icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
              to="/patient/reminders"
              tone="emerald"
            />
            <DashboardSummaryCard
              title="Profile Completion"
              value={`${dashboard.summary.profileCompletionPercentage}%`}
              subtitle={`${dashboard.profile.profileCompletion.completedFields} of ${dashboard.profile.profileCompletion.totalFields} profile items complete`}
              icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
              to="/patient/profile"
              tone="slate"
            />
          </div>
        ) : null}
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900">Quick Actions</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className="group flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-teal-300 hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700 transition-colors group-hover:bg-teal-600 group-hover:text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-slate-900 group-hover:text-teal-800">
                    {action.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{action.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Two-Column Main Content: Appointments + Records | Reminders + Notifications */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left column */}
        <div className="space-y-8 lg:col-span-7">
          {/* Upcoming Appointments */}
          <section aria-label="Upcoming appointments">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Upcoming Appointments
              </h2>
              <Link
                to="/patient/appointments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <span>View all appointments</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : dashboard && dashboard.upcomingAppointments.length > 0 ? (
              <div className="space-y-3">
                {dashboard.upcomingAppointments.map((apt) => (
                  <AppointmentCard
                    key={apt.id}
                    appointment={apt}
                    onViewDetails={setSelectedAppointment}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No upcoming appointments"
                description="You have no scheduled appointments on your account yet. Full appointment booking launches in Phase 6."
                icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
                actionLabel="Open Appointments Module"
                onAction={() => navigate('/patient/appointments')}
              />
            )}
          </section>

          {/* Recent Medical Records */}
          <section aria-label="Recent medical records">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Recent Medical Records
              </h2>
              <Link
                to="/patient/records"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <span>Open Medical Records</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : dashboard && dashboard.recentRecords.length > 0 ? (
              <div className="space-y-3">
                {dashboard.recentRecords.map((rec) => (
                  <MedicalRecordCard key={rec.id} record={rec} onView={setSelectedRecord} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No medical records uploaded"
                description="Your secured health documents (Laboratory, Prescription, Imaging, and General records) will appear here once Phase 7 upload storage is active."
                icon={<FolderHeart className="h-5 w-5" aria-hidden="true" />}
                actionLabel="Explore Medical Records Module"
                onAction={() => navigate('/patient/records')}
              />
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-8 lg:col-span-5">
          {/* Health Reminders Preview */}
          <section aria-label="Health reminders preview">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">Health Reminders</h2>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  to="/patient/reminders"
                  leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  className="h-8 px-2.5 text-xs"
                >
                  Add Reminder
                </Button>
                <Link
                  to="/patient/reminders"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View All
                </Link>
              </div>
            </div>

            {isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : dashboard && dashboard.upcomingReminders.length > 0 ? (
              <div className="space-y-2.5">
                {dashboard.upcomingReminders.map((rem) => (
                  <ReminderCard key={rem.id} reminder={rem} compact />
                ))}
              </div>
            ) : (
              <Card className="bg-white p-5 text-center">
                <BellRing className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-slate-900">No active reminders</p>
                <p className="mt-1 text-xs text-slate-500">
                  Create medication, checkup, or lab prep reminders stored in your account.
                </p>
                <Button variant="secondary" size="sm" to="/patient/reminders" className="mt-4">
                  Create Reminder
                </Button>
              </Card>
            )}
          </section>

          {/* Notifications */}
          <section aria-label="Notifications">
            <NotificationPanel
              notifications={notifications}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
            />
          </section>
        </div>
      </div>

      {/* Appointment Details Modal */}
      <Modal
        isOpen={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        title="Appointment Details"
        subtitle={selectedAppointment?.doctorName}
      >
        {selectedAppointment && (
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              <strong>Specialization:</strong> {selectedAppointment.specialization}
            </p>
            <p>
              <strong>Date &amp; Time:</strong>{' '}
              {new Date(selectedAppointment.appointmentDate).toLocaleDateString()} ·{' '}
              {selectedAppointment.timeLabel}
            </p>
            <p>
              <strong>Mode:</strong> {selectedAppointment.mode}
            </p>
            <p>
              <strong>Status:</strong> {selectedAppointment.status}
            </p>
            {selectedAppointment.notes && (
              <p>
                <strong>Notes:</strong> {selectedAppointment.notes}
              </p>
            )}
            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedAppointment(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Medical Record Details Modal */}
      <Modal
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.title ?? 'Medical Record'}
        subtitle={selectedRecord?.category}
      >
        {selectedRecord && (
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-2 rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <span>Record access is scoped strictly to your authenticated patient account.</span>
            </div>
            <p>
              <strong>File Type:</strong> {selectedRecord.fileType}
            </p>
            <p>
              <strong>Uploaded:</strong> {new Date(selectedRecord.uploadedAt).toLocaleString()}
            </p>
            {selectedRecord.summary && (
              <p>
                <strong>Notes:</strong> {selectedRecord.summary}
              </p>
            )}
            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedRecord(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
