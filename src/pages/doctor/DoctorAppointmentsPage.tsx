import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Video,
} from 'lucide-react';
import { VerificationGateCard } from '../../components/doctor/VerificationGateCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { bookingApi } from '../../services/bookingApi';
import {
  doctorApi,
  type DoctorAppointmentItem,
} from '../../services/doctorApi';
import { cn } from '../../utils/cn';

type DoctorTabKey = 'PENDING' | 'UPCOMING' | 'COMPLETED' | 'CLOSED';

const TABS: Array<{ label: string; key: DoctorTabKey }> = [
  { label: 'Pending Requests', key: 'PENDING' },
  { label: 'Upcoming', key: 'UPCOMING' },
  { label: 'Completed', key: 'COMPLETED' },
  { label: 'Cancelled / Declined', key: 'CLOSED' },
];

export function DoctorAppointmentsPage() {
  useDocumentTitle('Doctor Appointments');
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<DoctorTabKey>('PENDING');
  const [appointments, setAppointments] = useState<DoctorAppointmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerificationGated, setIsVerificationGated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [selected, setSelected] = useState<DoctorAppointmentItem | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    appointment: DoctorAppointmentItem;
    action: 'REJECT' | 'CANCEL';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsVerificationGated(false);
    try {
      const res = await doctorApi.getAppointments();
      setAppointments(res.appointments);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DOCTOR_VERIFICATION_PENDING') {
        setIsVerificationGated(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load appointments.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const handleConfirm = async (apt: DoctorAppointmentItem) => {
    setBusyId(apt.id);
    setActionError(null);
    setNotice(null);
    try {
      const res = await bookingApi.confirmDoctorAppointment(apt.id);
      setNotice(res.message);
      await loadAppointments();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to confirm appointment.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (apt: DoctorAppointmentItem) => {
    setBusyId(apt.id);
    setActionError(null);
    setNotice(null);
    try {
      const res = await bookingApi.completeDoctorAppointment(apt.id);
      setNotice(res.message);
      await loadAppointments();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to mark appointment completed.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReasonSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reasonModal) return;
    if (reasonText.trim().length < 3) {
      setReasonError('Please enter a brief reason (at least 3 characters).');
      return;
    }

    setBusyId(reasonModal.appointment.id);
    setReasonError(null);
    setActionError(null);
    try {
      const res =
        reasonModal.action === 'REJECT'
          ? await bookingApi.rejectDoctorAppointment(
              reasonModal.appointment.id,
              reasonText.trim()
            )
          : await bookingApi.cancelDoctorAppointment(
              reasonModal.appointment.id,
              reasonText.trim()
            );
      setNotice(res.message);
      setReasonModal(null);
      setReasonText('');
      await loadAppointments();
    } catch (err) {
      setReasonError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const tabCounts = useMemo(
    () => ({
      PENDING: appointments.filter((a) => a.status === 'PENDING').length,
      UPCOMING: appointments.filter((a) => a.status === 'UPCOMING').length,
      COMPLETED: appointments.filter((a) => a.status === 'COMPLETED').length,
      CLOSED: appointments.filter(
        (a) => a.status === 'CANCELLED' || a.status === 'REJECTED'
      ).length,
    }),
    [appointments]
  );

  const filtered = useMemo(() => {
    if (activeTab === 'CLOSED') {
      return appointments.filter(
        (a) => a.status === 'CANCELLED' || a.status === 'REJECTED'
      );
    }
    return appointments.filter((a) => a.status === activeTab);
  }, [appointments, activeTab]);

  if (isLoading) return <LoadingSkeleton rows={4} />;

  if (isVerificationGated) {
    return (
      <VerificationGateCard
        status={user?.doctorProfile?.verificationStatus ?? 'PENDING'}
        featureName="Appointments & Schedule Queue"
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load appointments"
        message={error}
        onRetry={loadAppointments}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div
        className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-1"
        role="tablist"
      >
        {TABS.map((tab) => {
          const count = tabCounts[tab.key];
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'rounded-md px-3.5 py-2 text-xs font-semibold transition-colors',
                active
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              )}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="h-6 w-6" aria-hidden="true" />}
          title={`No ${TABS.find((t) => t.key === activeTab)?.label.toLowerCase()}`}
          description="Incoming patient booking requests and confirmed visits will appear here automatically."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((apt) => (
            <Card
              key={apt.id}
              hoverable
              padding="md"
              className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {apt.patientName}
                  </h3>
                  <Badge
                    variant={
                      apt.status === 'UPCOMING'
                        ? 'teal'
                        : apt.status === 'PENDING'
                          ? 'amber'
                          : apt.status === 'COMPLETED'
                            ? 'emerald'
                            : 'neutral'
                    }
                    className={
                      apt.status === 'REJECTED'
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : undefined
                    }
                  >
                    {apt.status}
                  </Badge>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                    #{apt.id.slice(-8)}
                  </code>
                </div>
                <p className="mt-0.5 text-sm font-medium text-teal-700">
                  {apt.specialization}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {new Date(apt.appointmentDate).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {apt.timeLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Video className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {apt.consultationType || apt.mode}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                {apt.status === 'PENDING' && (
                  <>
                    <Button
                      size="sm"
                      isLoading={busyId === apt.id}
                      onClick={() => void handleConfirm(apt)}
                    >
                      Confirm
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === apt.id}
                      onClick={() => {
                        setReasonModal({ appointment: apt, action: 'REJECT' });
                        setReasonText('');
                        setReasonError(null);
                      }}
                    >
                      Decline
                    </Button>
                  </>
                )}

                {apt.status === 'UPCOMING' && (
                  <>
                    <Button
                      size="sm"
                      isLoading={busyId === apt.id}
                      onClick={() => void handleComplete(apt)}
                    >
                      Mark Completed
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === apt.id}
                      onClick={() => {
                        setReasonModal({ appointment: apt, action: 'CANCEL' });
                        setReasonText('');
                        setReasonError(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </>
                )}

                <Button variant="outline" size="sm" onClick={() => setSelected(apt)}>
                  Details
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Appointment Details Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Visit with ${selected.patientName}` : 'Appointment Details'}
        subtitle={selected?.specialization}
      >
        {selected && (
          <div className="space-y-3 text-sm text-slate-600">
            <div className="flex items-center justify-between">
              <Badge
                variant={
                  selected.status === 'UPCOMING'
                    ? 'teal'
                    : selected.status === 'PENDING'
                      ? 'amber'
                      : selected.status === 'COMPLETED'
                        ? 'emerald'
                        : 'neutral'
                }
                className={
                  selected.status === 'REJECTED'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : undefined
                }
              >
                {selected.status}
              </Badge>
              <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">
                ID: {selected.id}
              </code>
            </div>
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <p>
                <strong>Date:</strong>{' '}
                {new Date(selected.appointmentDate).toLocaleDateString()}
              </p>
              <p>
                <strong>Time Slot:</strong> {selected.timeLabel}
              </p>
              <p>
                <strong>Mode:</strong> {selected.consultationType || selected.mode}
              </p>
              <p>
                <strong>Patient Notes:</strong>{' '}
                {selected.notes || 'No pre-visit notes provided.'}
              </p>
              {selected.cancellationReason && (
                <p className="text-rose-700">
                  <strong>Cancellation Reason:</strong> {selected.cancellationReason}
                </p>
              )}
              {selected.rejectionReason && (
                <p className="text-rose-700">
                  <strong>Decline Reason:</strong> {selected.rejectionReason}
                </p>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="ghost" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Decline / Cancel Reason Modal */}
      <Modal
        isOpen={Boolean(reasonModal)}
        onClose={() => !busyId && setReasonModal(null)}
        title={
          reasonModal?.action === 'REJECT'
            ? 'Decline Appointment Request'
            : 'Cancel Confirmed Appointment'
        }
        subtitle={
          reasonModal
            ? `Patient: ${reasonModal.appointment.patientName} (${reasonModal.appointment.timeLabel})`
            : undefined
        }
      >
        <form onSubmit={handleReasonSubmit} className="space-y-4">
          {reasonError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {reasonError}
            </div>
          )}
          <Textarea
            label="Reason for Patient Notification"
            id="doctor-apt-reason"
            rows={3}
            required
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Explain clearly so the patient can rebook another slot..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(busyId)}
              onClick={() => setReasonModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={Boolean(busyId)}
            >
              {reasonModal?.action === 'REJECT'
                ? 'Decline Request'
                : 'Cancel Appointment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
