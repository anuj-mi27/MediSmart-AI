import { Calendar, Clock, MapPin, Stethoscope, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AppointmentStatus, PatientAppointment } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface AppointmentCardProps {
  appointment: PatientAppointment;
  onViewDetails: (appointment: PatientAppointment) => void;
  onRequestCancel?: (appointment: PatientAppointment) => void;
  onRequestReschedule?: (appointment: PatientAppointment) => void;
}

const STATUS_BADGE: Record<
  AppointmentStatus,
  { variant: 'teal' | 'emerald' | 'amber' | 'neutral'; label: string; className?: string }
> = {
  PENDING: { variant: 'amber', label: 'Pending Approval' },
  UPCOMING: { variant: 'teal', label: 'Confirmed' },
  COMPLETED: { variant: 'emerald', label: 'Completed' },
  CANCELLED: { variant: 'neutral', label: 'Cancelled' },
  REJECTED: {
    variant: 'neutral',
    label: 'Declined',
    className: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

export function AppointmentCard({
  appointment,
  onViewDetails,
  onRequestCancel,
  onRequestReschedule,
}: AppointmentCardProps) {
  const badge = STATUS_BADGE[appointment.status] ?? STATUS_BADGE.UPCOMING;
  const formattedDate = new Date(appointment.appointmentDate).toLocaleDateString(
    undefined,
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }
  );
  const canModify =
    appointment.status === 'UPCOMING' || appointment.status === 'PENDING';

  return (
    <Card
      hoverable
      padding="md"
      className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <Stethoscope className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-slate-900">
              {appointment.doctorName}
            </h3>
            <Badge variant={badge.variant} className={badge.className}>
              {badge.label}
            </Badge>
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
              #{appointment.id.slice(-8)}
            </code>
          </div>
          <p className="mt-0.5 text-sm font-medium text-teal-700">
            {appointment.specialization}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {formattedDate}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {appointment.timeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {appointment.consultationType || appointment.mode}
            </span>
            {appointment.clinicName && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {appointment.clinicName}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:self-center">
        {appointment.doctorId && (
          <Link
            to={`/patient/doctors/${appointment.doctorId}`}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 px-2 py-1"
          >
            Doctor Profile
          </Link>
        )}
        {canModify && onRequestReschedule && appointment.doctorId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRequestReschedule(appointment)}
          >
            Reschedule
          </Button>
        )}
        {canModify && onRequestCancel && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRequestCancel(appointment)}
          >
            Cancel
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => onViewDetails(appointment)}>
          Details
        </Button>
      </div>
    </Card>
  );
}
