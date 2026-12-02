import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  ShieldCheck,
  Stethoscope,
  Video,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/Input';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import {
  bookingApi,
  type AppointmentDetail,
  type ConsultationType,
  type DoctorSlotsResponse,
  type GeneratedTimeSlot,
  type PublicVerifiedDoctorDetail,
} from '../../services/bookingApi';
import { cn } from '../../utils/cn';

function formatLocalYyyyMmDd(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function PatientDoctorBookingPage() {
  const { id: doctorId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<PublicVerifiedDoctorDetail | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // 7-step booking state
  const [selectedDate, setSelectedDate] = useState<string>(() => formatLocalYyyyMmDd(0));
  const [consultationType, setConsultationType] = useState<ConsultationType>(
    'Video Consultation'
  );
  const [slotsData, setSlotsData] = useState<DoctorSlotsResponse | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<GeneratedTimeSlot | null>(null);
  const [notes, setNotes] = useState('');
  const [step, setStep] = useState<'SELECT' | 'REVIEW' | 'CONFIRMED'>('SELECT');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<AppointmentDetail | null>(null);

  useDocumentTitle(doctor ? `Book with ${doctor.fullName}` : 'Doctor Profile & Booking');

  const loadDoctor = useCallback(async () => {
    if (!doctorId) return;
    setIsLoadingProfile(true);
    setProfileError(null);
    try {
      const res = await bookingApi.getDoctorProfile(doctorId);
      setDoctor(res.doctor);
      if (res.doctor.supportedModes.length === 1) {
        setConsultationType(res.doctor.supportedModes[0]);
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to load doctor profile.');
    } finally {
      setIsLoadingProfile(false);
    }
  }, [doctorId]);

  useEffect(() => {
    void loadDoctor();
  }, [loadDoctor]);

  const loadSlots = useCallback(
    async (dateStr: string, mode: ConsultationType) => {
      if (!doctorId) return;
      setIsLoadingSlots(true);
      setSlotsError(null);
      try {
        const res = await bookingApi.getDoctorSlots(doctorId, dateStr, mode);
        setSlotsData(res);
        setSelectedSlot((prev) =>
          prev && res.slots.some((s) => s.startTime === prev.startTime) ? prev : null
        );
      } catch (err) {
        setSlotsError(
          err instanceof Error ? err.message : 'Unable to load available time slots.'
        );
      } finally {
        setIsLoadingSlots(false);
      }
    },
    [doctorId]
  );

  useEffect(() => {
    if (doctor && selectedDate) {
      void loadSlots(selectedDate, consultationType);
    }
  }, [doctor, selectedDate, consultationType, loadSlots]);

  const quickDates = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const value = formatLocalYyyyMmDd(i);
        const dt = new Date(`${value}T12:00:00`);
        return {
          value,
          label:
            i === 0
              ? 'Today'
              : i === 1
                ? 'Tomorrow'
                : dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        };
      }),
    []
  );

  const handleConfirmBooking = async () => {
    if (!doctorId || !selectedSlot) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await bookingApi.createAppointment({
        doctorId,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        consultationType,
        notes: notes.trim() || undefined,
      });
      setConfirmedBooking(res.appointment);
      setStep('CONFIRMED');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to create appointment booking.';
      setSubmitError(message);
      if (err instanceof ApiRequestError && err.status === 409) {
        // Reload slots immediately so the patient sees updated availability
        setStep('SELECT');
        setSelectedSlot(null);
        await loadSlots(selectedDate, consultationType);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingProfile) {
    return <LoadingSkeleton rows={5} />;
  }

  if (profileError || !doctor) {
    return (
      <div className="space-y-4">
        <Link
          to="/patient/doctors"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Verified Doctors
        </Link>
        <ErrorState
          title="Doctor unavailable"
          message={profileError ?? 'This doctor profile could not be found.'}
          onRetry={loadDoctor}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/patient/doctors"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Verified Doctors
        </Link>
        <Badge variant="emerald">Verified Clinician</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Doctor Profile Sidebar */}
        <div className="space-y-4 lg:col-span-5">
          <Card padding="lg">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 font-display text-xl font-bold text-teal-800">
                {doctor.fullName
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-bold text-slate-900">
                    {doctor.fullName}
                  </h1>
                </div>
                <p className="text-sm font-semibold text-teal-700">{doctor.specialization}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <Award className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {doctor.qualification} &bull; {doctor.experience} years experience
                </p>
              </div>
            </div>

            {doctor.biography && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  About Clinician
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {doctor.biography}
                </p>
              </div>
            )}

            <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
              {doctor.clinicName && (
                <p className="flex items-start gap-2">
                  <Building2
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-slate-900">Clinic:</strong> {doctor.clinicName}
                  </span>
                </p>
              )}
              {doctor.clinicAddress && (
                <p className="flex items-start gap-2">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-slate-900">Address:</strong> {doctor.clinicAddress}
                  </span>
                </p>
              )}
              <p className="flex items-start gap-2">
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-slate-900">Slot Duration:</strong>{' '}
                  {doctor.slotDurationMinutes} minutes
                  {doctor.bufferMinutes > 0 ? ` (${doctor.bufferMinutes}m buffer)` : ''}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <Globe
                  className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-slate-900">Clinic Timezone:</strong> {doctor.timezone}
                </span>
              </p>
              {doctor.consultationInfo && (
                <p className="flex items-start gap-2">
                  <Stethoscope
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-slate-900">Consultation Notes:</strong>{' '}
                    {doctor.consultationInfo}
                  </span>
                </p>
              )}
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Weekly Availability
              </h2>
              {doctor.weeklyAvailability.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  No recurring consultation hours published yet.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {doctor.weeklyAvailability.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{w.dayName}</span>
                      <span className="text-slate-600">
                        {w.startTime}–{w.endTime} ({w.consultationMode})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Multi-Step Booking Workspace */}
        <div className="lg:col-span-7">
          {step === 'CONFIRMED' && confirmedBooking ? (
            <Card padding="lg" className="border-emerald-200 bg-emerald-50/30">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      {confirmedBooking.status === 'PENDING'
                        ? 'Appointment Request Submitted'
                        : 'Appointment Confirmed'}
                    </h2>
                    <Badge
                      variant={
                        confirmedBooking.status === 'PENDING' ? 'amber' : 'emerald'
                      }
                    >
                      {confirmedBooking.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    Booking ID:{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                      {confirmedBooking.id}
                    </code>
                  </p>
                </div>
              </div>

              <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Doctor
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {confirmedBooking.doctorName}
                  </p>
                  <p className="text-xs text-teal-700">{confirmedBooking.specialization}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Date &amp; Time
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {new Date(confirmedBooking.appointmentDate).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="text-xs text-slate-600">
                    {confirmedBooking.timeLabel} ({confirmedBooking.timezone})
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Consultation Type
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {confirmedBooking.consultationType}
                  </p>
                </div>
                {confirmedBooking.notes && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Notes Shared
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700">
                      {confirmedBooking.notes}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Button onClick={() => navigate('/patient/appointments')}>
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  View My Appointments
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setConfirmedBooking(null);
                    setSelectedSlot(null);
                    setNotes('');
                    setStep('SELECT');
                    void loadSlots(selectedDate, consultationType);
                  }}
                >
                  Book Another Slot
                </Button>
              </div>
            </Card>
          ) : step === 'REVIEW' && selectedSlot ? (
            <Card padding="lg">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                    Step 2 of 2 &bull; Review &amp; Confirm
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                    Review Appointment Summary
                  </h2>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep('SELECT')}
                  disabled={isSubmitting}
                >
                  Edit Selection
                </Button>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Clinician</span>
                  <span className="font-semibold text-slate-900">
                    {doctor.fullName} ({doctor.specialization})
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Date</span>
                  <span className="font-semibold text-slate-900">{selectedDate}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Time Slot</span>
                  <span className="font-semibold text-slate-900">
                    {selectedSlot.timeLabel} ({doctor.timezone})
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Consultation Mode</span>
                  <span className="font-semibold text-slate-900">{consultationType}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Duration</span>
                  <span className="font-medium text-slate-800">
                    {selectedSlot.durationMinutes} minutes
                  </span>
                </div>
                {notes.trim() && (
                  <div className="border-t border-slate-200 pt-2">
                    <span className="block text-xs font-semibold text-slate-500">
                      Visit Reason / Notes
                    </span>
                    <p className="mt-1 text-slate-800">{notes.trim()}</p>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>
                  {doctor.requiresApproval
                    ? 'Your request will be reserved immediately and marked Pending until the clinician confirms.'
                    : 'Your appointment will be confirmed immediately upon submission.'}
                </span>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <Button
                  variant="ghost"
                  onClick={() => setStep('SELECT')}
                  disabled={isSubmitting}
                >
                  Back
                </Button>
                <Button onClick={handleConfirmBooking} isLoading={isSubmitting}>
                  Confirm &amp; Book Appointment
                </Button>
              </div>
            </Card>
          ) : (
            <Card padding="lg" className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  Step 1 of 2 &bull; Choose Date, Mode &amp; Slot
                </p>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                  Book an Appointment
                </h2>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Consultation Type Selector */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Consultation Mode
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(['Video Consultation', 'In-Person'] as ConsultationType[]).map((mode) => {
                    const isSupported =
                      doctor.supportedModes.length === 0 ||
                      doctor.supportedModes.includes(mode);
                    const active = consultationType === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        disabled={!isSupported}
                        onClick={() => {
                          setConsultationType(mode);
                          setSelectedSlot(null);
                        }}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors',
                          active
                            ? 'border-teal-600 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                          !isSupported && 'cursor-not-allowed opacity-45'
                        )}
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date Selection */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Select Appointment Date
                  </label>
                  <div className="w-52">
                    <Input
                      id="booking-date-input"
                      label="Calendar Date"
                      type="date"
                      min={formatLocalYyyyMmDd(0)}
                      max={formatLocalYyyyMmDd(90)}
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setSelectedSlot(null);
                      }}
                    />
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1">
                  {quickDates.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => {
                        setSelectedDate(d.value);
                        setSelectedSlot(null);
                      }}
                      className={cn(
                        'shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                        selectedDate === d.value
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backend Computed Slots */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Available Time Slots ({doctor.timezone})
                  </label>
                  {slotsData && (
                    <span className="text-xs text-slate-500">
                      {slotsData.slots.length} slot{slotsData.slots.length === 1 ? '' : 's'} available
                    </span>
                  )}
                </div>

                {isLoadingSlots ? (
                  <LoadingSkeleton rows={2} />
                ) : slotsError ? (
                  <ErrorState
                    title="Unable to check slots"
                    message={slotsError}
                    onRetry={() => void loadSlots(selectedDate, consultationType)}
                  />
                ) : !slotsData || slotsData.slots.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-600">
                    <Calendar className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                    <p className="font-semibold text-slate-800">
                      {slotsData?.isUnavailable
                        ? slotsData.unavailableReason || 'Doctor unavailable on this date.'
                        : `No available ${consultationType} slots on ${selectedDate}.`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try selecting another date or switching the consultation mode.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {slotsData.slots.map((slot) => {
                      const active = selectedSlot?.startTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={cn(
                            'rounded-lg border px-3 py-2.5 text-left text-xs transition-all',
                            active
                              ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-500/20'
                              : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-slate-50'
                          )}
                        >
                          <span
                            className={cn(
                              'block font-semibold',
                              active ? 'text-teal-900' : 'text-slate-900'
                            )}
                          >
                            {slot.timeLabel}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-slate-500">
                            {slot.durationMinutes} min &bull; {slot.consultationMode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reason / Notes */}
              <Textarea
                label="Reason for Visit / Clinical Notes (optional)"
                id="booking-notes"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share symptoms, follow-up questions, or referral context for your doctor..."
              />

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  disabled={!selectedSlot}
                  onClick={() => {
                    setSubmitError(null);
                    setStep('REVIEW');
                  }}
                >
                  Continue to Review
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
