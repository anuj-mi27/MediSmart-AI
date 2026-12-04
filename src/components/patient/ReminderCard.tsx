import {
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Pause,
  Pencil,
  Pill,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type { PatientReminder, ReminderStatus } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

interface ReminderCardProps {
  reminder: PatientReminder;
  onToggleComplete?: (reminder: PatientReminder) => void;
  onTogglePause?: (reminder: PatientReminder) => void;
  onLogStatus?: (reminder: PatientReminder, status: 'TAKEN' | 'SKIPPED') => void;
  onEdit?: (reminder: PatientReminder) => void;
  onDelete?: (reminder: PatientReminder) => void;
  compact?: boolean;
}

const STATUS_META: Record<ReminderStatus, { label: string; variant: 'teal' | 'emerald' | 'neutral' }> = {
  ACTIVE: { label: 'Active', variant: 'teal' },
  COMPLETED: { label: 'Completed', variant: 'emerald' },
  PAUSED: { label: 'Paused', variant: 'neutral' },
};

const FREQUENCY_LABEL: Record<string, string> = {
  ONCE: 'One-time',
  DAILY: 'Daily',
  TWICE_DAILY: 'Twice daily',
  WEEKLY: 'Weekly',
};

export function ReminderCard({
  reminder,
  onToggleComplete,
  onTogglePause,
  onLogStatus,
  onEdit,
  onDelete,
  compact = false,
}: ReminderCardProps) {
  const statusMeta = STATUS_META[reminder.status];

  return (
    <Card padding={compact ? 'sm' : 'md'} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3 min-w-0">
        {onToggleComplete ? (
          <button
            type="button"
            onClick={() => onToggleComplete(reminder)}
            aria-label={
              reminder.status === 'COMPLETED' ? 'Mark reminder active' : 'Mark reminder completed'
            }
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              reminder.status === 'COMPLETED'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-teal-300 hover:text-teal-700'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
            {reminder.isMedication ? (
              <Pill className="h-4 w-4" aria-hidden="true" />
            ) : (
              <BellRing className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`font-display text-sm font-bold ${
                reminder.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-900'
              }`}
            >
              {reminder.isMedication && reminder.medicineName ? reminder.medicineName : reminder.title}
            </h3>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            {reminder.isMedication && (
              <Badge variant="teal">
                <span className="inline-flex items-center gap-1">
                  <Pill className="h-3 w-3" aria-hidden="true" />
                  Medication
                </span>
              </Badge>
            )}
            {reminder.dosage && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {reminder.dosage}
              </span>
            )}
            {reminder.isSamplePreview && <Badge variant="amber">Dev Sample</Badge>}
          </div>

          {reminder.isMedication && reminder.title && reminder.medicineName && reminder.title !== reminder.medicineName && (
            <p className="mt-0.5 text-xs font-medium text-slate-700">{reminder.title}</p>
          )}

          {reminder.notes && !compact && (
            <p className="mt-1 text-xs text-slate-600">{reminder.notes}</p>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {reminder.startDate || reminder.scheduledDate}
              {reminder.endDate ? ` → ${reminder.endDate}` : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {reminder.scheduledTime}
            </span>
            {reminder.frequency && (
              <span className="text-[11px] font-medium text-slate-500">
                {FREQUENCY_LABEL[reminder.frequency] ?? reminder.frequency}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {!compact && reminder.isMedication && reminder.status === 'ACTIVE' && onLogStatus && (
          <>
            <button
              type="button"
              onClick={() => onLogStatus(reminder, 'TAKEN')}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Taken
            </button>
            <button
              type="button"
              onClick={() => onLogStatus(reminder, 'SKIPPED')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Skipped
            </button>
          </>
        )}

        {onTogglePause && reminder.status !== 'COMPLETED' && (
          <button
            type="button"
            onClick={() => onTogglePause(reminder)}
            aria-label={reminder.status === 'PAUSED' ? 'Resume reminder' : 'Pause reminder'}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            {reminder.status === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        )}

        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(reminder)}
            aria-label={`Edit ${reminder.title}`}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(reminder)}
            aria-label={`Delete ${reminder.title}`}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </Card>
  );
}
