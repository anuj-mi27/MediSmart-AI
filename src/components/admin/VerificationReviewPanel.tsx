import { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  Phone,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { adminApi, type AdminDoctorDetail } from '../../services/adminApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Modal } from '../ui/Modal';
import { AccountStatusBadge, VerificationStatusBadge } from './StatusBadges';

interface VerificationReviewPanelProps {
  doctor: AdminDoctorDetail;
  onApprove: () => void;
  onReject: () => void;
  onRequestInfo: () => void;
  isProcessing?: boolean;
}

export function VerificationReviewPanel({
  doctor,
  onApprove,
  onReject,
  onRequestInfo,
  isProcessing = false,
}: VerificationReviewPanelProps) {
  const [inspectingDoc, setInspectingDoc] = useState<{
    title: string;
    documentType: string;
    referenceCode: string;
    submittedAt: string;
    clinicianName: string;
    medicalRegistrationNumber: string;
    qualification: string;
    specialization: string;
    securityNotice: string;
  } | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  const handleInspectDoc = async (docId: string) => {
    setLoadingDoc(true);
    try {
      const res = await adminApi.getDoctorDocument(doctor.userId, docId);
      setInspectingDoc(res.document);
    } finally {
      setLoadingDoc(false);
    }
  };

  return (
    <Card padding="lg" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
            <Stethoscope className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">{doctor.fullName}</h2>
              <VerificationStatusBadge status={doctor.verificationStatus} />
              <AccountStatusBadge status={doctor.accountStatus} />
            </div>
            <p className="mt-1 text-sm font-medium text-teal-700">
              {doctor.specialization} · {doctor.qualification}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {doctor.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {doctor.phone}
              </span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 sm:text-right">
          <p>Submitted: {new Date(doctor.submittedAt).toLocaleString()}</p>
          {doctor.resubmittedAt && (
            <p className="mt-0.5 font-medium text-teal-700">
              Resubmitted: {new Date(doctor.resubmittedAt).toLocaleString()}
            </p>
          )}
          {doctor.reviewedByAdminName && (
            <p className="mt-0.5">Last reviewed by: {doctor.reviewedByAdminName}</p>
          )}
        </div>
      </div>

      {/* Credential & Clinic Grid */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Medical Registration Number</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
            {doctor.medicalRegistrationNumber}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Years of Experience</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">{doctor.experience} years</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Contact Verification</p>
          <div className="mt-1 flex gap-1.5">
            <Badge variant={doctor.emailVerified ? 'emerald' : 'amber'}>
              Email {doctor.emailVerified ? 'Verified' : 'Pending'}
            </Badge>
            <Badge variant={doctor.phoneVerified ? 'emerald' : 'amber'}>
              Phone {doctor.phoneVerified ? 'Verified' : 'Pending'}
            </Badge>
          </div>
        </div>
        <div>
          <p className="text-xs text-slate-500">Clinic / Hospital</p>
          <p className="mt-0.5 text-sm font-medium text-slate-900">
            {doctor.clinicName || 'Not provided'}
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs text-slate-500">Clinic Address</p>
          <p className="mt-0.5 text-sm text-slate-800">{doctor.clinicAddress || 'Not provided'}</p>
        </div>
      </div>

      {/* Profile Bio & Consultation Info */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Professional Biography
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {doctor.biography || 'No biography submitted yet.'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Consultation Information
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {doctor.consultationInfo || 'No consultation notes provided.'}
          </p>
        </div>
      </div>

      {/* Reviewer Notes / Doctor Resubmission Notes */}
      {(doctor.verificationNotes || doctor.resubmissionNotes) && (
        <div className="space-y-3">
          {doctor.verificationNotes && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
              <strong>Previous Administrator Review Note:</strong> {doctor.verificationNotes}
            </div>
          )}
          {doctor.resubmissionNotes && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-950">
              <strong>Doctor Resubmission Explanation:</strong> {doctor.resubmissionNotes}
            </div>
          )}
        </div>
      )}

      {/* Submitted Verification Documents (Secured Admin-Only Access) */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Submitted Verification Documents
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Lock className="h-3 w-3 text-teal-600" aria-hidden="true" />
            Admin-Only Access
          </span>
        </div>

        {doctor.documents.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            No separate verification document records attached; credential declaration is recorded
            above.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {doctor.documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-slate-900">{doc.title}</p>
                    <p className="text-slate-500">
                      Type: {doc.documentType} · Ref: {doc.referenceCode} · Submitted{' '}
                      {new Date(doc.submittedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={loadingDoc}
                  onClick={() => handleInspectDoc(doc.id)}
                  className="h-7 bg-white px-2.5 text-xs"
                >
                  Inspect Document
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Decision Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
        <Button
          variant="outline"
          size="sm"
          disabled={isProcessing}
          onClick={onRequestInfo}
          leftIcon={<HelpCircle className="h-4 w-4" aria-hidden="true" />}
        >
          Request Additional Info
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={isProcessing}
          onClick={onReject}
          leftIcon={<XCircle className="h-4 w-4" aria-hidden="true" />}
          className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50"
        >
          Reject Doctor
        </Button>
        <Button
          variant="primary"
          size="sm"
          isLoading={isProcessing}
          onClick={onApprove}
          leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        >
          Approve &amp; Verify Doctor
        </Button>
      </div>

      <Modal
        isOpen={Boolean(inspectingDoc)}
        onClose={() => setInspectingDoc(null)}
        title={inspectingDoc?.title ?? 'Verification Record'}
        subtitle={inspectingDoc?.clinicianName}
      >
        {inspectingDoc && (
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-2 rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <span>{inspectingDoc.securityNotice}</span>
            </div>
            <p>
              <strong>Document Type:</strong> {inspectingDoc.documentType}
            </p>
            <p>
              <strong>Reference Code:</strong>{' '}
              <span className="font-mono">{inspectingDoc.referenceCode}</span>
            </p>
            <p>
              <strong>Specialization &amp; Qualification:</strong> {inspectingDoc.specialization} ·{' '}
              {inspectingDoc.qualification}
            </p>
            <p>
              <strong>Submitted:</strong> {new Date(inspectingDoc.submittedAt).toLocaleString()}
            </p>
            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setInspectingDoc(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
