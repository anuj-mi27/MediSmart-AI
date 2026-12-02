import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import {
  bookingApi,
  type AvailabilityMode,
  type DoctorAvailabilityConfig,
} from '../../services/bookingApi';

interface AvailabilityCalendarProps {
  initialConfig: DoctorAvailabilityConfig;
  onUpdated: (config: DoctorAvailabilityConfig) => void;
}

const ORDERED_DAYS: Array<{ dayOfWeek: number; label: string }> = [
  { dayOfWeek: 1, label: 'Monday' },
  { dayOfWeek: 2, label: 'Tuesday' },
  { dayOfWeek: 3, label: 'Wednesday' },
  { dayOfWeek: 4, label: 'Thursday' },
  { dayOfWeek: 5, label: 'Friday' },
  { dayOfWeek: 6, label: 'Saturday' },
  { dayOfWeek: 0, label: 'Sunday' },
];

const TIMEZONES = [
  { label: 'UTC (Coordinated Universal Time)', value: 'UTC' },
  { label: 'Asia/Kolkata (IST)', value: 'Asia/Kolkata' },
  { label: 'America/New_York (ET)', value: 'America/New_York' },
  { label: 'America/Chicago (CT)', value: 'America/Chicago' },
  { label: 'America/Los_Angeles (PT)', value: 'America/Los_Angeles' },
  { label: 'Europe/London (GMT/BST)', value: 'Europe/London' },
];

export function AvailabilityCalendar({
  initialConfig,
  onUpdated,
}: AvailabilityCalendarProps) {
  const [config, setConfig] = useState<DoctorAvailabilityConfig>(initialConfig);
  const [slotDurationMinutes, setSlotDurationMinutes] = useState<number>(
    initialConfig.settings.slotDurationMinutes
  );
  const [bufferMinutes, setBufferMinutes] = useState<number>(
    initialConfig.settings.bufferMinutes
  );
  const [timezone, setTimezone] = useState<string>(initialConfig.settings.timezone || 'UTC');
  const [requiresApproval, setRequiresApproval] = useState<boolean>(
    initialConfig.settings.requiresApproval
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Weekly slot modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [mode, setMode] = useState<AvailabilityMode>('Video & In-Person');
  const [slotError, setSlotError] = useState<string | null>(null);

  // Date override form
  const [overrideDate, setOverrideDate] = useState('');
  const [overrideType, setOverrideType] = useState<'UNAVAILABLE' | 'CUSTOM'>('UNAVAILABLE');
  const [overrideStart, setOverrideStart] = useState('09:00');
  const [overrideEnd, setOverrideEnd] = useState('13:00');
  const [overrideMode, setOverrideMode] = useState<AvailabilityMode>('Video & In-Person');
  const [overrideReason, setOverrideReason] = useState('');

  const persistWeeklyConfig = async (
    nextSlots: DoctorAvailabilityConfig['weeklySlots'],
    nextSettings = {
      slotDurationMinutes,
      bufferMinutes,
      timezone,
      requiresApproval,
    },
    successLabel = 'Availability schedule saved.'
  ) => {
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await bookingApi.replaceDoctorAvailability({
        slotDurationMinutes: nextSettings.slotDurationMinutes,
        bufferMinutes: nextSettings.bufferMinutes,
        timezone: nextSettings.timezone,
        requiresApproval: nextSettings.requiresApproval,
        slots: nextSlots.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          consultationMode: s.consultationMode,
          isActive: s.isActive,
        })),
      });
      setConfig(updated);
      onUpdated(updated);
      setSuccessMsg(successLabel);
      return true;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save availability configuration.'
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const openAddModal = (presetDayOfWeek = 1) => {
    setEditingSlotId(null);
    setDayOfWeek(presetDayOfWeek);
    setStartTime('09:00');
    setEndTime('12:00');
    setMode('Video & In-Person');
    setSlotError(null);
    setModalOpen(true);
  };

  const openEditModal = (slot: DoctorAvailabilityConfig['weeklySlots'][number]) => {
    setEditingSlotId(slot.id);
    setDayOfWeek(slot.dayOfWeek);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setMode(slot.consultationMode);
    setSlotError(null);
    setModalOpen(true);
  };

  const handleSaveSlot = async (e: FormEvent) => {
    e.preventDefault();
    setSlotError(null);
    if (startTime >= endTime) {
      setSlotError('End time must be after start time.');
      return;
    }

    const otherSlots = editingSlotId
      ? config.weeklySlots.filter((s) => s.id !== editingSlotId)
      : config.weeklySlots;

    const overlapping = otherSlots.find(
      (s) =>
        s.dayOfWeek === dayOfWeek &&
        s.isActive &&
        startTime < s.endTime &&
        endTime > s.startTime
    );
    if (overlapping) {
      setSlotError(
        `This range overlaps an existing window (${overlapping.startTime} - ${overlapping.endTime}).`
      );
      return;
    }

    const dayLabel =
      ORDERED_DAYS.find((d) => d.dayOfWeek === dayOfWeek)?.label ?? 'Monday';
    const nextSlots = editingSlotId
      ? config.weeklySlots.map((s) =>
          s.id === editingSlotId
            ? {
                ...s,
                dayOfWeek,
                dayName: dayLabel,
                startTime,
                endTime,
                consultationMode: mode,
                isActive: true,
              }
            : s
        )
      : [
          ...config.weeklySlots,
          {
            id: `new-${Date.now()}`,
            dayOfWeek,
            dayName: dayLabel,
            startTime,
            endTime,
            consultationMode: mode,
            isActive: true,
          },
        ];

    const ok = await persistWeeklyConfig(
      nextSlots,
      undefined,
      editingSlotId ? 'Availability window updated.' : 'Availability window added.'
    );
    if (ok) {
      setModalOpen(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    const nextSlots = config.weeklySlots.filter((s) => s.id !== slotId);
    await persistWeeklyConfig(nextSlots, undefined, 'Availability window removed.');
  };

  const handleClearDay = async (targetDayOfWeek: number) => {
    const nextSlots = config.weeklySlots.filter((s) => s.dayOfWeek !== targetDayOfWeek);
    await persistWeeklyConfig(nextSlots, undefined, 'Day marked unavailable.');
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    await persistWeeklyConfig(
      config.weeklySlots,
      {
        slotDurationMinutes,
        bufferMinutes,
        timezone,
        requiresApproval,
      },
      'Scheduling preferences saved.'
    );
  };

  const handleSaveOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!overrideDate) return;
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await bookingApi.upsertDoctorAvailabilityOverride({
        date: overrideDate,
        isUnavailable: overrideType === 'UNAVAILABLE',
        startTime: overrideType === 'CUSTOM' ? overrideStart : null,
        endTime: overrideType === 'CUSTOM' ? overrideEnd : null,
        consultationMode: overrideType === 'CUSTOM' ? overrideMode : null,
        reason: overrideReason.trim() || null,
      });
      setConfig(updated);
      onUpdated(updated);
      setOverrideDate('');
      setOverrideReason('');
      setSuccessMsg('Date-specific exception saved.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save date exception.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOverride = async (overrideId: string) => {
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await bookingApi.deleteDoctorAvailabilityOverride(overrideId);
      setConfig(updated);
      onUpdated(updated);
      setSuccessMsg('Date exception removed.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to remove date exception.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{successMsg}</span>
        </div>
      )}

      <Card padding="lg">
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Appointment Slot &amp; Booking Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Slots shown to patients are automatically calculated from these rules, your weekly
                hours, and live bookings.
              </p>
            </div>
            <Button type="submit" size="sm" isLoading={isSaving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Preferences
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Appointment Duration"
              id="availability-duration"
              value={String(slotDurationMinutes)}
              onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
              options={[
                { label: '15 minutes', value: '15' },
                { label: '30 minutes', value: '30' },
                { label: '45 minutes', value: '45' },
                { label: '60 minutes', value: '60' },
              ]}
            />
            <Select
              label="Buffer Between Slots"
              id="availability-buffer"
              value={String(bufferMinutes)}
              onChange={(e) => setBufferMinutes(Number(e.target.value))}
              options={[
                { label: 'No buffer (0 min)', value: '0' },
                { label: '5 minutes', value: '5' },
                { label: '10 minutes', value: '10' },
                { label: '15 minutes', value: '15' },
                { label: '30 minutes', value: '30' },
              ]}
            />
            <Select
              label="Clinic Timezone"
              id="availability-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              options={TIMEZONES}
            />
            <Select
              label="Booking Confirmation Mode"
              id="availability-approval"
              value={requiresApproval ? 'APPROVAL' : 'AUTO'}
              onChange={(e) => setRequiresApproval(e.target.value === 'APPROVAL')}
              options={[
                { label: 'Require Doctor Approval (Pending)', value: 'APPROVAL' },
                { label: 'Instant Confirmation (Upcoming)', value: 'AUTO' },
              ]}
            />
          </div>
        </form>
      </Card>

      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Weekly Consultation Schedule</h2>
            <p className="text-xs text-slate-500">
              Add one or more non-overlapping ranges per day. Days without windows are marked
              unavailable.
            </p>
          </div>
          <Button type="button" size="sm" onClick={() => openAddModal(1)} disabled={isSaving}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Availability Window
          </Button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ORDERED_DAYS.map((dayObj) => {
            const daySlots = config.weeklySlots.filter((s) => s.dayOfWeek === dayObj.dayOfWeek);
            return (
              <div
                key={dayObj.dayOfWeek}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {dayObj.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={daySlots.length > 0 ? 'teal' : 'neutral'}>
                        {daySlots.length > 0 ? `${daySlots.length} window(s)` : 'Off'}
                      </Badge>
                      {daySlots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleClearDay(dayObj.dayOfWeek)}
                          className="text-[11px] font-medium text-slate-400 hover:text-rose-600"
                          title={`Clear ${dayObj.label}`}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {daySlots.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-400">Unavailable for bookings</p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {daySlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="rounded-md border border-slate-200 bg-white p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 font-semibold text-slate-800">
                              <Clock className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                              {slot.startTime} – {slot.endTime}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(slot)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label={`Edit ${dayObj.label} window ${slot.startTime}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSlot(slot.id)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Delete ${dayObj.label} window ${slot.startTime}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {slot.consultationMode}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openAddModal(dayObj.dayOfWeek)}
                  className="mt-3 flex items-center justify-center gap-1 rounded-md border border-dashed border-slate-300 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add window
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Date-Specific Exceptions &amp; Holidays
            </h2>
            <p className="text-xs text-slate-500">
              Block clinic holidays or define special custom hours for specific calendar dates.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveOverride} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            label="Date"
            id="override-date"
            type="date"
            value={overrideDate}
            onChange={(e) => setOverrideDate(e.target.value)}
            required
          />
          <Select
            label="Exception Type"
            id="override-type"
            value={overrideType}
            onChange={(e) => setOverrideType(e.target.value as 'UNAVAILABLE' | 'CUSTOM')}
            options={[
              { label: 'Mark Unavailable (Holiday)', value: 'UNAVAILABLE' },
              { label: 'Custom Hours Override', value: 'CUSTOM' },
            ]}
          />
          {overrideType === 'CUSTOM' ? (
            <>
              <Input
                label="Start Time"
                id="override-start"
                type="time"
                value={overrideStart}
                onChange={(e) => setOverrideStart(e.target.value)}
                required
              />
              <Input
                label="End Time"
                id="override-end"
                type="time"
                value={overrideEnd}
                onChange={(e) => setOverrideEnd(e.target.value)}
                required
              />
              <Select
                label="Consultation Mode"
                id="override-mode"
                value={overrideMode}
                onChange={(e) => setOverrideMode(e.target.value as AvailabilityMode)}
                options={[
                  { label: 'Video & In-Person', value: 'Video & In-Person' },
                  { label: 'Video Only', value: 'Video Only' },
                  { label: 'In-Person', value: 'In-Person' },
                ]}
              />
            </>
          ) : (
            <div className="sm:col-span-2 lg:col-span-3">
              <Input
                label="Reason / Holiday Note (optional)"
                id="override-reason"
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Medical conference or public holiday"
              />
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
            <Button type="submit" variant="secondary" size="sm" isLoading={isSaving}>
              <CalendarOff className="h-4 w-4" aria-hidden="true" />
              Save Date Exception
            </Button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {config.overrides.length === 0 ? (
            <p className="text-xs text-slate-400">No date-specific overrides scheduled.</p>
          ) : (
            config.overrides.map((ov) => (
              <span
                key={ov.id}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <span className="font-semibold text-slate-900">{ov.date}</span>
                <span>
                  {ov.isUnavailable
                    ? `Unavailable${ov.reason ? ` (${ov.reason})` : ''}`
                    : `Custom: ${ov.startTime}–${ov.endTime} (${ov.consultationMode})`}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDeleteOverride(ov.id)}
                  className="text-slate-400 hover:text-rose-600"
                  aria-label={`Remove exception for ${ov.date}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            ))
          )}
        </div>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSlotId ? 'Edit Availability Window' : 'Add Availability Window'}
        subtitle="Configure recurring weekly consultation hours for patients."
      >
        <form onSubmit={handleSaveSlot} className="space-y-4">
          {slotError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {slotError}
            </div>
          )}
          <Select
            label="Day of Week"
            id="slot-day"
            value={String(dayOfWeek)}
            onChange={(e) => setDayOfWeek(Number(e.target.value))}
            options={ORDERED_DAYS.map((d) => ({
              label: d.label,
              value: String(d.dayOfWeek),
            }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Start Time"
              id="slot-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="End Time"
              id="slot-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
          <Select
            label="Consultation Mode"
            id="slot-mode"
            options={[
              { label: 'Video & In-Person', value: 'Video & In-Person' },
              { label: 'Video Only', value: 'Video Only' },
              { label: 'In-Person', value: 'In-Person' },
            ]}
            value={mode}
            onChange={(e) => setMode(e.target.value as AvailabilityMode)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              {editingSlotId ? 'Save Changes' : 'Add Window'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
