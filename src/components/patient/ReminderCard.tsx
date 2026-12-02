import { BellRing, Calendar, CheckCircle2, Clock, Pencil, Trash2 } from 'lucide-react';
import type { PatientReminder, ReminderStatus } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

interface ReminderCardProps {
  reminder: PatientReminder;
  onToggleComplete?: (reminder: PatientReminder) => void;
  onEdit?: (reminder: PatientReminder) => void;
  onDelete?: (reminder: PatientReminder) => void;
  compact?: boolean;
}

const STATUS_META: Record<ReminderStatus, { label: string; variant: 'teal' | 'emerald' | 'neutral' }> = {
  ACTIVE: { label: 'Active', variant: 'teal' },
  COMPLETED: { label: 'Completed', variant: 'emerald' },
  PAUSED: { label: 'Paused', variant: 'neutral' },
};

export function ReminderCard({
  reminder,
  onToggleComplete,
  onEdit,
  onDelete,
  compact = false,
}: ReminderCardProps) {
  const statusMeta = STATUS_META[reminder.status];

  return (
    <Card padding={compact ? 'sm' : 'md'} className="flex items-start justify-between gap-3">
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
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`font-display text-sm font-bold ${
                reminder.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-900'
              }`}
            >
              {reminder.title}
            </h3>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            {reminder.isSamplePreview && <Badge variant="amber">Dev Sample</Badge>}
          </div>

          {reminder.notes && !compact && (
            <p className="mt-1 text-xs text-slate-600">{reminder.notes}</p>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {reminder.scheduledDate}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {reminder.scheduledTime}
            </span>
          </div>
        </div>
      </div>

      {(onEdit || onDelete) && (
        <div className="flex shrink-0 items-center gap-1">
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
      )}
    </Card>
  );
}
