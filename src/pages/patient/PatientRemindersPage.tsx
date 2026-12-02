import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, Info, Plus } from 'lucide-react';
import { ReminderCard } from '../../components/patient/ReminderCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Input, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { patientApi, type PatientReminder } from '../../services/patientApi';

export function PatientRemindersPage() {
  useDocumentTitle('Health Reminders');

  const [reminders, setReminders] = useState<PatientReminder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<PatientReminder | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<PatientReminder | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadReminders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await patientApi.getReminders();
      setReminders(res.reminders);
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
    setEditingReminder(null);
    setTitle('');
    setNotes('');
    setScheduledDate(new Date().toISOString().slice(0, 10));
    setScheduledTime('09:00');
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (rem: PatientReminder) => {
    setEditingReminder(rem);
    setTitle(rem.title);
    setNotes(rem.notes ?? '');
    setScheduledDate(rem.scheduledDate);
    setScheduledTime(rem.scheduledTime);
    setFormError(null);
    setFormModalOpen(true);
  };

  const handleSaveReminder = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 2) {
      setFormError('Reminder title must be at least 2 characters.');
      return;
    }
    if (!scheduledDate || !scheduledTime) {
      setFormError('Please provide both a date and time.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingReminder) {
        const res = await patientApi.updateReminder(editingReminder.id, {
          title: title.trim(),
          notes: notes.trim() || null,
          scheduledDate,
          scheduledTime,
        });
        setReminders((prev) =>
          prev.map((item) => (item.id === editingReminder.id ? res.reminder : item))
        );
      } else {
        const res = await patientApi.createReminder({
          title: title.trim(),
          notes: notes.trim() || undefined,
          scheduledDate,
          scheduledTime,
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
              <h2 className="font-display text-lg font-bold text-slate-900">Health Reminders</h2>
              <Badge variant="teal">Saved to Account</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Create and organize personal health, medication, and appointment prep reminders.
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
            Reminders are securely stored in your MediSmart AI account. Automated SMS/email
            push delivery will be connected in a later notification-delivery phase.
          </span>
        </div>
      </Card>

      {error ? (
        <ErrorState title="Could not load reminders" message={error} onRetry={loadReminders} />
      ) : isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : reminders.length === 0 ? (
        <EmptyState
          title="No health reminders yet"
          description="Keep track of lab fasting windows, annual checkups, or daily medication schedules."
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
              onEdit={openEditModal}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingReminder ? 'Edit Reminder' : 'New Health Reminder'}
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          {formError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {formError}
            </p>
          )}
          <Input
            id="reminder-title"
            label="Reminder Title"
            placeholder="e.g. Fasting lipid panel appointment prep"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSaving}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="reminder-date"
              label="Date"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              disabled={isSaving}
              required
            />
            <Input
              id="reminder-time"
              label="Time"
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              disabled={isSaving}
              required
            />
          </div>
          <Textarea
            id="reminder-notes"
            label="Notes (Optional)"
            placeholder="Any additional preparation instructions..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSaving}
            className="min-h-[84px]"
          />
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFormModalOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              {editingReminder ? 'Save Changes' : 'Create Reminder'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title="Delete Reminder"
        description={`Are you sure you want to delete "${deleteTarget?.title ?? ''}"? This action cannot be undone.`}
        confirmLabel="Delete Reminder"
      />
    </div>
  );
}
