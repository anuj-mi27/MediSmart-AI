import { ShieldAlert } from 'lucide-react';
import type { DoctorVerificationStatus } from '../../services/authApi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface VerificationGateCardProps {
  status: DoctorVerificationStatus;
  featureName: string;
}

export function VerificationGateCard({ status, featureName }: VerificationGateCardProps) {
  return (
    <Card padding="lg" className="border-amber-200 bg-amber-50/40">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-white text-amber-700">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Administrator Verification Required
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              Access to <strong>{featureName}</strong> is restricted until your medical credentials
              are verified by an administrator in Phase 5. Current status:{' '}
              <strong>{status}</strong>.
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          size="sm"
          to="/doctor/verification"
          className="shrink-0 whitespace-nowrap"
        >
          View Verification Status
        </Button>
      </div>
    </Card>
  );
}
