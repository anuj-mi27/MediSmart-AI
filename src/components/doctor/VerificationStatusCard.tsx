import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import type { DoctorVerificationStatus } from '../../services/authApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface VerificationStatusCardProps {
  status: DoctorVerificationStatus;
  message: string;
  notes?: string | null;
  submittedAt: string;
  compact?: boolean;
}

export const VERIFICATION_STATUS_META: Record<
  DoctorVerificationStatus,
  {
    label: string;
    variant: 'amber' | 'emerald' | 'neutral' | 'teal';
    icon: typeof Clock;
    bannerTone: string;
  }
> = {
  PENDING: {
    label: 'Pending Verification',
    variant: 'amber',
    icon: Clock,
    bannerTone: 'border-amber-200 bg-amber-50/70 text-amber-950',
  },
  VERIFIED: {
    label: 'Verified',
    variant: 'emerald',
    icon: CheckCircle2,
    bannerTone: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
  },
  REJECTED: {
    label: 'Rejected',
    variant: 'neutral',
    icon: XCircle,
    bannerTone: 'border-rose-200 bg-rose-50/70 text-rose-950',
  },
  NEEDS_ADDITIONAL_INFO: {
    label: 'Additional Information Required',
    variant: 'amber',
    icon: AlertTriangle,
    bannerTone: 'border-amber-200 bg-amber-50/70 text-amber-950',
  },
};

export function VerificationStatusCard({
  status,
  message,
  notes,
  submittedAt,
  compact = false,
}: VerificationStatusCardProps) {
  const meta = VERIFICATION_STATUS_META[status];
  const Icon = meta.icon;

  return (
    <Card padding="md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-navy-900">
            <ShieldAlert className="h-5 w-5 text-teal-700" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Verification Status
              </h2>
              <Badge variant={meta.variant}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{meta.label}</span>
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Submitted on {new Date(submittedAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <Button variant="outline" size="sm" to="/doctor/verification">
          View Details
        </Button>
      </div>

      <div className={`mt-4 rounded-lg border p-3.5 text-xs leading-relaxed ${meta.bannerTone}`}>
        <p className="font-medium">{message}</p>
        {notes && !compact && (
          <p className="mt-1.5 border-t border-current/15 pt-1.5">
            <strong>Reviewer Note:</strong> {notes}
          </p>
        )}
      </div>
    </Card>
  );
}
