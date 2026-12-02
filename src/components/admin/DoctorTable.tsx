import { CheckCircle2, Eye, HelpCircle, ShieldCheck, UserX, XCircle } from 'lucide-react';
import type { AdminDoctorRow } from '../../services/adminApi';
import { Button } from '../ui/Button';
import { AccountStatusBadge, VerificationStatusBadge } from './StatusBadges';

interface DoctorTableProps {
  doctors: AdminDoctorRow[];
  onViewProfile: (doctor: AdminDoctorRow) => void;
  onReviewCredentials: (doctor: AdminDoctorRow) => void;
  onApprove: (doctor: AdminDoctorRow) => void;
  onReject: (doctor: AdminDoctorRow) => void;
  onRequestInfo: (doctor: AdminDoctorRow) => void;
  onToggleSuspend: (doctor: AdminDoctorRow) => void;
}

export function DoctorTable({
  doctors,
  onViewProfile,
  onReviewCredentials,
  onApprove,
  onReject,
  onRequestInfo,
  onToggleSuspend,
}: DoctorTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-3.5 py-3">Doctor</th>
            <th className="px-3.5 py-3">Specialty &amp; Qual.</th>
            <th className="px-3.5 py-3">Reg. Number</th>
            <th className="px-3.5 py-3">Exp.</th>
            <th className="px-3.5 py-3">Verification</th>
            <th className="px-3.5 py-3">Account</th>
            <th className="px-3.5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {doctors.map((doc) => {
            const isSuspended = doc.accountStatus === 'SUSPENDED';
            return (
              <tr key={doc.userId} className="transition-colors hover:bg-slate-50/70">
                <td className="px-3.5 py-3">
                  <p className="font-semibold text-slate-900">{doc.fullName}</p>
                  <p className="text-xs text-slate-500 break-all">{doc.email}</p>
                </td>
                <td className="px-3.5 py-3">
                  <p className="text-slate-800">{doc.specialization}</p>
                  <p className="text-xs text-slate-500">{doc.qualification}</p>
                </td>
                <td className="px-3.5 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                  {doc.medicalRegistrationNumber}
                </td>
                <td className="px-3.5 py-3 text-xs text-slate-600 whitespace-nowrap">
                  {doc.experience} yrs
                </td>
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <VerificationStatusBadge status={doc.verificationStatus} />
                </td>
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <AccountStatusBadge status={doc.accountStatus} />
                </td>
                <td className="px-3.5 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onViewProfile(doc)}
                      title="View Doctor Profile"
                      className="h-7 px-2 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onReviewCredentials(doc)}
                      className="h-7 px-2 text-xs"
                    >
                      Review
                    </Button>
                    {doc.verificationStatus !== 'VERIFIED' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onApprove(doc)}
                        title="Approve Doctor"
                        className="h-7 px-2 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRequestInfo(doc)}
                      title="Request Additional Information"
                      className="h-7 px-2 text-xs"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onReject(doc)}
                      title="Reject Doctor"
                      className="h-7 border-rose-200 px-2 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onToggleSuspend(doc)}
                      title={isSuspended ? 'Reactivate Doctor' : 'Suspend Doctor'}
                      className={`h-7 px-2 text-xs ${
                        isSuspended
                          ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      {isSuspended ? (
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
