import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CalendarCheck, CheckCircle2, Clock } from 'lucide-react';
import { AppointmentCard } from '../../components/patient/AppointmentCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  bookingApi,
  type ConsultationType,
  type DoctorSlotsResponse,
  type GeneratedTimeSlot,
} from '../../services/bookingApi';
import {
  patientApi,
  type PatientAppointment,
} from '../../services/patientApi';
import { cn } from '../../utils/cn';

type TabKey = 'UPCOMING' | 'PENDING' | 'COMPLETED' | 'CLOSED';

const TABS: Array<{ label: string; key: TabKey }> = [
  { label: 'Upcoming', key: 'UPCOMING' },
  { label: 'Pending', key: 'PENDING' },
  { label: 'Completed', key: 'COMPLETED' },
  { label: 'Cancelled / Declined', key: 'CLOSED' },
];

function todayYyyyMmDd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function PatientAppointmentsPage() {
  useDocumentTitle('Appointments');
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TabKey>('UPCOMING');
  const [appointments, setAppointments] = useState<PatientAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedAppointment, setSelectedAppointment] =
    useState<PatientAppointment | null>(null);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<PatientAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] =
    useState<PatientAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayYyyyMmDd);
  const [rescheduleMode, setRescheduleMode] =
    useState<ConsultationType>('Video Consultation');
  const [rescheduleSlots, setRescheduleSlots] =
    useState<DoctorSlotsResponse | null>(null);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] =
    useState<GeneratedTimeSlot | null>(null);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);

  const loadAppointments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await patientApi.getAppointments();
      setAppointments(res.appointments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const loadRescheduleSlots = useCallback(
    async (doctorId: string, date: string, mode: ConsultationType) => {
      setLoadingRescheduleSlots(true);
      setRescheduleError(null);
      try {
        const res = await bookingApi.getDoctorSlots(doctorId, date, mode);
        setRescheduleSlots(res);
        setSelectedRescheduleSlot(null);
      } catch (err) {
        setRescheduleError(
          err instanceof Error ? err.message : 'Unable to fetch available slots.'
        );
      } finally {
        setLoadingRescheduleSlots(false);
      }
    },
    []
  );

  const openRescheduleModal = (apt: PatientAppointment) => {
    if (!apt.doctorId) return;
    const defaultDate = apt.appointmentDate.slice(0, 10) >= todayYyyyMmDd()
      ? apt.appointmentDate.slice(0, 10)
      : todayYyyyMmDd();
    const initialMode: ConsultationType =
      apt.consultationType === 'In-Person' || apt.mode === 'In-Person'
        ? 'In-Person'
        : 'Video Consultation';
    setRescheduleTarget(apt);
    setRescheduleDate(defaultDate);
    setRescheduleMode(initialMode);
    setSelectedRescheduleSlot(null);
    setRescheduleReason('');
    setRescheduleError(null);
    void loadRescheduleSlots(apt.doctorId, defaultDate, initialMode);
  };

  const handleConfirmCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      setCancelError('Please enter a brief cancellation reason (at least 3 characters).');
      return;
    }

    setIsCancelling(true);
    setCancelError(null);
    try {
      const res = await bookingApi.cancelPatientAppointment(cancelTarget.id, {
        reason: cancelReason.trim(),
        confirmed: true,
      });
      setNotice(res.message);
      setCancelTarget(null);
      setCancelReason('');
      await loadAppointments();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to cancel appointment.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleConfirmReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !selectedRescheduleSlot) return;

    setIsRescheduling(true);
    setRescheduleError(null);
    try {
      const res = await bookingApi.reschedulePatientAppointment(rescheduleTarget.id, {
        date: rescheduleDate,
        startTime: selectedRescheduleSlot.startTime,
        consultationType: rescheduleMode,
        reason: rescheduleReason.trim() || undefined,
      });
      setNotice(res.message);
      setRescheduleTarget(null);
      await loadAppointments();
    } catch (err) {
      setRescheduleError(
        err instanceof Error ? err.message : 'Unable to reschedule appointment.'
      );
      if (rescheduleTarget.doctorId) {
        await loadRescheduleSlots(
          rescheduleTarget.doctorId,
          rescheduleDate,
          rescheduleMode
        );
      }
    } finally {
      setIsRescheduling(false);
    }
  };

  const tabCounts = useMemo(
    () => ({
      UPCOMING: appointments.filter((a) => a.status === 'UPCOMING').length,
      PENDING: appointments.filter((a) => a.status === 'PENDING').length,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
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

        <Button size="sm" onClick={() => navigate('/patient/doctors')}>
          <CalendarCheck className="h-4 w-4" aria-hidden="true" />
          Book Appointment
        </Button>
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

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorState
          title="Could not load appointments"
          message={error}
          onRetry={loadAppointments}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="h-6 w-6" aria-hidden="true" />}
          title={`No ${TABS.find((t) => t.key === activeTab)?.label.toLowerCase()} appointments`}
          description="Browse verified MediSmart AI doctors to schedule a Video or In-Person consultation."
          actionLabel="Find Verified Doctors"
          onAction={() => navigate('/patient/doctors')}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((appointment) => (
            <AppointmentCard
              key={appointment.id}
              appointment={appointment}
              onViewDetails={setSelectedAppointment}
              onRequestCancel={(apt) => {
                setCancelTarget(apt);
                setCancelReason('');
                setCancelError(null);
              }}
              onRequestReschedule={openRescheduleModal}
            />
          ))}
        </div>
      )}

      {/* Details Modal */}
      <Modal
        isOpen={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        title={selectedAppointment?.doctorName ?? 'Appointment Details'}
        subtitle={selectedAppointment?.specialization}
      >
        {selectedAppointment && (
          <div className="space-y-4 text-sm text-slate-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge
                variant={
                  selectedAppointment.status === 'UPCOMING'
                    ? 'teal'
                    : selectedAppointment.status === 'PENDING'
                      ? 'amber'
                      : selectedAppointment.status === 'COMPLETED'
                        ? 'emerald'
                        : 'neutral'
                }
                className={
                  selectedAppointment.status === 'REJECTED'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : undefined
                }
              >
                {selectedAppointment.status}
              </Badge>
              <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                ID: {selectedAppointment.id}
              </code>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <p>
                <strong className="text-slate-900">Date:</strong>{' '}
                {new Date(selectedAppointment.appointmentDate).toLocaleDateString(
                  undefined,
                  {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  }
                )}
              </p>
              <p>
                <strong className="text-slate-900">Time:</strong>{' '}
                {selectedAppointment.timeLabel}{' '}
                {selectedAppointment.timezone ? `(${selectedAppointment.timezone})` : ''}
              </p>
              <p>
                <strong className="text-slate-900">Consultation Mode:</strong>{' '}
                {selectedAppointment.consultationType || selectedAppointment.mode}
              </p>
              {selectedAppointment.clinicName && (
                <p>
                  <strong className="text-slate-900">Clinic:</strong>{' '}
                  {selectedAppointment.clinicName}
                  {selectedAppointment.clinicAddress
                    ? ` — ${selectedAppointment.clinicAddress}`
                    : ''}
                </p>
              )}
              {selectedAppointment.notes && (
                <p>
                  <strong className="text-slate-900">Notes:</strong>{' '}
                  {selectedAppointment.notes}
                </p>
              )}
              {selectedAppointment.cancellationReason && (
                <p className="text-rose-700">
                  <strong>Cancellation Reason:</strong>{' '}
                  {selectedAppointment.cancellationReason}
                </p>
              )}
              {selectedAppointment.rejectionReason && (
                <p className="text-rose-700">
                  <strong>Decline Reason:</strong>{' '}
                  {selectedAppointment.rejectionReason}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-1">
              {selectedAppointment.doctorId ? (
                <Link
                  to={`/patient/doctors/${selectedAppointment.doctorId}`}
                  onClick={() => setSelectedAppointment(null)}
                >
                  <Button variant="outline" size="sm">
                    View Doctor Profile
                  </Button>
                </Link>
              ) : (
                <span />
              )}
              <Button variant="ghost" onClick={() => setSelectedAppointment(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => !isCancelling && setCancelTarget(null)}
        title="Cancel Appointment"
        subtitle={
          cancelTarget
            ? `Cancelling appointment with ${cancelTarget.doctorName} (${cancelTarget.timeLabel}).`
            : undefined
        }
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          {cancelError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{cancelError}</span>
            </div>
          )}
          <Textarea
            label="Reason for Cancellation"
            id="patient-cancel-reason"
            rows={3}
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Let your doctor know why you need to cancel..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isCancelling}
              onClick={() => setCancelTarget(null)}
            >
              Keep Appointment
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={isCancelling}
            >
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        isOpen={Boolean(rescheduleTarget)}
        onClose={() => !isRescheduling && setRescheduleTarget(null)}
        title="Reschedule Appointment"
        subtitle={
          rescheduleTarget
            ? `Choose a new verified time slot with ${rescheduleTarget.doctorName}.`
            : undefined
        }
      >
        {rescheduleTarget && (
          <form onSubmit={handleConfirmReschedule} className="space-y-4">
            {rescheduleError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{rescheduleError}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="New Date"
                id="reschedule-date"
                type="date"
                min={todayYyyyMmDd()}
                value={rescheduleDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setRescheduleDate(nextDate);
                  if (rescheduleTarget.doctorId && nextDate) {
                    void loadRescheduleSlots(
                      rescheduleTarget.doctorId,
                      nextDate,
                      rescheduleMode
                    );
                  }
                }}
                required
              />
              <Select
                label="Consultation Mode"
                id="reschedule-mode"
                value={rescheduleMode}
                onChange={(e) => {
                  const nextMode = e.target.value as ConsultationType;
                  setRescheduleMode(nextMode);
                  if (rescheduleTarget.doctorId) {
                    void loadRescheduleSlots(
                      rescheduleTarget.doctorId,
                      rescheduleDate,
                      nextMode
                    );
                  }
                }}
                options={[
                  { label: 'Video Consultation', value: 'Video Consultation' },
                  { label: 'In-Person', value: 'In-Person' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Available Slots
              </label>
              {loadingRescheduleSlots ? (
                <LoadingSkeleton rows={2} />
              ) : !rescheduleSlots || rescheduleSlots.slots.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                  {rescheduleSlots?.unavailableReason ||
                    'No available slots for this date and mode.'}
                </p>
              ) : (
                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1">
                  {rescheduleSlots.slots.map((slot) => {
                    const active = selectedRescheduleSlot?.startTime === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        onClick={() => setSelectedRescheduleSlot(slot)}
                        className={cn(
                          'flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold',
                          active
                            ? 'border-teal-600 bg-teal-50 text-teal-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        )}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                        {slot.timeLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <Textarea
              label="Reason for Rescheduling (optional)"
              id="reschedule-reason"
              rows={2}
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              placeholder="Optional note for your doctor..."
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isRescheduling}
                onClick={() => setRescheduleTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!selectedRescheduleSlot}
                isLoading={isRescheduling}
              >
                Confirm Reschedule
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
