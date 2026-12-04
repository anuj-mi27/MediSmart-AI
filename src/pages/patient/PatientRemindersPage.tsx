import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, History, Info, Pill, Plus } from 'lucide-react';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { ReminderCard } from '../../components/patient/ReminderCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/apiClient';
import {
  patientApi,
  type PatientReminder,
  type ReminderHistoryEntry,
} from '../../services/patientApi';

export function PatientRemindersPage() {
  useDocumentTitle('Health & Medication Reminders');
  const [reminders, setReminders] = useState<PatientReminder[]>([]);
  const [history, setHistory] = useState<ReminderHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<PatientReminder | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [isMedication, setIsMedication] = useState(true);
  const [medicineName, setMedicineName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<'ONCE' | 'DAILY' | 'TWICE_DAILY' | 'WEEKLY'>('DAILY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PatientReminder | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadReminders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [remRes, histRes] = await Promise.all([
        patientApi.getReminders(),
        patientApi.getReminderHistory(),
      ]);
      setReminders(remRes.reminders);
      setHistory(histRes.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reminders.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReminders();
  }, [loadReminders]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingReminder(null);
    setTitle('');
    setNotes('');
    setScheduledDate(today);
    setScheduledTime('09:00');
    setIsMedication(true);
    setMedicineName('');
    setDosage('');
    setFrequency('DAILY');
    setStartDate(today);
    setEndDate('');
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (rem: PatientReminder) => {
    setEditingReminder(rem);
    setTitle(rem.title);
    setNotes(rem.notes ?? '');
    setScheduledDate(rem.scheduledDate);
    setScheduledTime(rem.scheduledTime);
    setIsMedication(Boolean(rem.isMedication));
    setMedicineName(rem.medicineName ?? '');
    setDosage(rem.dosage ?? '');
    setFrequency((rem.frequency as 'ONCE' | 'DAILY' | 'TWICE_DAILY' | 'WEEKLY') || 'DAILY');
    setStartDate(rem.startDate ?? rem.scheduledDate);
    setEndDate(rem.endDate ?? '');
    setFormError(null);
    setFormModalOpen(true);
  };

  const handleSaveReminder = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFormError(null);
    const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

    try {
      const resolvedTitle = title.trim() || (isMedication ? medicineName.trim() : '');
      if (editingReminder) {
        const res = await patientApi.updateReminder(editingReminder.id, {
          title: resolvedTitle,
          notes: notes.trim() || null,
          scheduledDate,
          scheduledTime,
          isMedication,
          medicineName: isMedication ? medicineName.trim() || resolvedTitle : null,
          dosage: isMedication ? dosage.trim() || null : null,
          frequency,
          startDate: startDate || scheduledDate,
          endDate: endDate || null,
          timezone: detectedTz,
        });
        setReminders((prev) =>
          prev.map((item) => (item.id === editingReminder.id ? res.reminder : item))
        );
      } else {
        const res = await patientApi.createReminder({
          title: resolvedTitle,
          notes: notes.trim() || undefined,
          scheduledDate,
          scheduledTime,
          isMedication,
          medicineName: isMedication ? medicineName.trim() || resolvedTitle : undefined,
          dosage: isMedication ? dosage.trim() || undefined : undefined,
          frequency,
          startDate: startDate || scheduledDate,
          endDate: endDate || undefined,
          timezone: detectedTz,
        });
        setReminders((prev) => [...prev, res.reminder]);
      }
      setFormModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof ApiRequestError ? err.message : 'Unable to save reminder right now.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleComplete = async (rem: PatientReminder) => {
    const nextStatus = rem.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED';
    const res = await patientApi.updateReminder(rem.id, { status: nextStatus });
    setReminders((prev) => prev.map((item) => (item.id === rem.id ? res.reminder : item)));
  };

  const handleTogglePause = async (rem: PatientReminder) => {
    const nextStatus = rem.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    const res = await patientApi.updateReminder(rem.id, { status: nextStatus });
    setReminders((prev) => prev.map((item) => (item.id === rem.id ? res.reminder : item)));
  };

  const handleLogStatus = async (rem: PatientReminder, status: 'TAKEN' | 'SKIPPED') => {
    const res = await patientApi.logReminderStatus(rem.id, { status });
    setFeedback(res.message);
    setHistory((prev) => [res.entry, ...prev.filter((h) => h.id !== res.entry.id)]);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await patientApi.deleteReminder(deleteTarget.id);
      setReminders((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Smart Medication &amp; Health Reminders
              </h2>
              <Badge variant="teal">Synced to Account</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Schedule medication doses, appointment prep, and health reminders with adherence history.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            className="shrink-0 whitespace-nowrap"
          >
            Add Reminder
          </Button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            MediSmart AI does not prescribe or recommend medication dosages. Always enter only the
            medicine name and dosage confirmed by your doctor or prescription.
          </span>
        </div>

        {feedback && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {feedback}
          </p>
        )}
      </Card>

      {error ? (
        <ErrorState title="Could not load reminders" message={error} onRetry={loadReminders} />
      ) : isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : reminders.length === 0 ? (
        <EmptyState
          title="No health or medication reminders yet"
          description="Keep track of daily medications, lab fasting windows, or upcoming checkups."
          icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
          actionLabel="Create Your First Reminder"
          onAction={openCreateModal}
        />
      ) : (
        <div className="space-y-3">
          {reminders.map((rem) => (
            <ReminderCard
              key={rem.id}
              reminder={rem}
              onToggleComplete={handleToggleComplete}
              onTogglePause={handleTogglePause}
              onLogStatus={handleLogStatus}
              onEdit={openEditModal}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Reminder History */}
      <Card padding="lg">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <History className="h-4 w-4 text-teal-600" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-slate-900">Reminder History</h3>
        </div>
        {history.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No reminder logs yet. Mark a medication reminder as Taken or Skipped, or wait for scheduled alerts.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {history.slice(0, 10).map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {entry.medicineName || entry.title}
                    {entry.dosage ? ` (${entry.dosage})` : ''}
                  </p>
                  <p className="text-slate-500">Scheduled: {entry.scheduledFor}</p>
                </div>
                <Badge
                  variant={
                    entry.status === 'TAKEN'
                      ? 'emerald'
                      : entry.status === 'SKIPPED'
                        ? 'amber'
                        : 'teal'
                  }
                >
                  {entry.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingReminder ? 'Edit Reminder' : 'New Health / Medication Reminder'}
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          {formError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {formError}
            </p>
          )}

          <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
            <span className="inline-flex items-center gap-2">
              <Pill className="h-4 w-4 text-teal-600" aria-hidden="true" />
              This is a Medication Reminder
            </span>
            <input
              type="checkbox"
              checked={isMedication}
              onChange={(e) => setIsMedication(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          {isMedication ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="medicine-name"
                label="Medicine Name"
                placeholder="e.g. Metformin"
                value={medicineName}
                onChange={(e) => setMedicineName(e.target.value)}
                required
              />
              <Input
                id="medicine-dosage"
                label="Confirmed Dosage"
                placeholder="e.g. 500 mg after meal"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
              />
            </div>
          ) : null}

          <Input
            id="reminder-title"
            label={isMedication ? 'Reminder Label (optional)' : 'Reminder Title'}
            placeholder={
              isMedication ? 'e.g. Morning diabetes medicine' : 'e.g. Fasting lipid panel prep'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required={!isMedication}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              id="reminder-start-date"
              label="Start Date"
              type="date"
              value={startDate || scheduledDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setScheduledDate(e.target.value);
              }}
              required
            />
            <Input
              id="reminder-end-date"
              label="End Date (optional)"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
            <Input
              id="reminder-time"
              label="Reminder Time"
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="reminder-frequency" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Frequency
            </label>
            <select
              id="reminder-frequency"
              value={frequency}
              onChange={(e) =>
                setFrequency(e.target.value as 'ONCE' | 'DAILY' | 'TWICE_DAILY' | 'WEEKLY')
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="DAILY">Daily</option>
              <option value="TWICE_DAILY">Twice Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="ONCE">One-time</option>
            </select>
          </div>

          <div>
            <label htmlFor="reminder-notes" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Notes (optional)
            </label>
            <textarea
              id="reminder-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Take with water or follow doctor instructions"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setFormModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              {editingReminder ? 'Save Changes' : 'Save Reminder'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Reminder?"
        description={`Are you sure you want to remove "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Delete Reminder"
        isLoading={isDeleting}
      />
    </div>
  );
}
