import type { AccountStatus, DoctorVerificationStatus } from '../../services/authApi';
import { Badge } from '../ui/Badge';

export function VerificationStatusBadge({ status }: { status: DoctorVerificationStatus }) {
  switch (status) {
    case 'VERIFIED':
      return <Badge variant="emerald">Verified</Badge>;
    case 'PENDING':
      return <Badge variant="amber">Pending</Badge>;
    case 'NEEDS_ADDITIONAL_INFO':
      return <Badge variant="amber">Additional Info Required</Badge>;
    case 'REJECTED':
      return <Badge variant="neutral">Rejected</Badge>;
  }
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  switch (status) {
    case 'ACTIVE':
      return <Badge variant="emerald">Active</Badge>;
    case 'PENDING_VERIFICATION':
      return <Badge variant="amber">Pending Verification</Badge>;
    case 'SUSPENDED':
      return (
        <Badge variant="neutral" className="border-rose-200 bg-rose-50 text-rose-700">
          Suspended
        </Badge>
      );
    case 'LOCKED':
      return (
        <Badge variant="neutral" className="border-rose-200 bg-rose-50 text-rose-700">
          Locked
        </Badge>
      );
  }
}
