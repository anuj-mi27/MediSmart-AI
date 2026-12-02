import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, Send } from 'lucide-react';
import { VERIFICATION_STATUS_META } from '../../components/doctor/VerificationStatusCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { doctorApi, type DoctorVerificationDetails } from '../../services/doctorApi';

const SPECIALIZATION_OPTIONS = [
  { label: 'Cardiology', value: 'Cardiology' },
  { label: 'Internal Medicine', value: 'Internal Medicine' },
  { label: 'Dermatology', value: 'Dermatology' },
  { label: 'Pediatrics', value: 'Pediatrics' },
  { label: 'Endocrinology', value: 'Endocrinology' },
  { label: 'Neurology', value: 'Neurology' },
  { label: 'General Practice', value: 'General Practice' },
];

export function DoctorVerificationPage() {
  useDocumentTitle('Credential Verification');

  const [verification, setVerification] = useState<DoctorVerificationDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Resubmission form fields
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');
  const [medicalRegistrationNumber, setMedicalRegistrationNumber] = useState('');
  const [experience, setExperience] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadVerification = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await doctorApi.getVerificationStatus();
      setVerification(res.verification);
      setSpecialization(res.verification.credentials.specialization);
      setQualification(res.verification.credentials.qualification);
      setMedicalRegistrationNumber(res.verification.credentials.medicalRegistrationNumber);
      setExperience(String(res.verification.credentials.experience));
      setClinicName(res.verification.credentials.clinicName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification status.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVerification();
  }, [loadVerification]);

  const handleResubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitFeedback(null);

    if (additionalDetails.trim().length < 10) {
      setSubmitFeedback({
        type: 'error',
        message: 'Please provide at least 10 characters explaining your updated credentials.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await doctorApi.resubmitVerification({
        specialization: specialization.trim(),
        qualification: qualification.trim(),
        medicalRegistrationNumber: medicalRegistrationNumber.trim(),
        experience: Number(experience),
        clinicName: clinicName.trim() || null,
        additionalDetails: additionalDetails.trim(),
      });
      setVerification(res.verification);
      setAdditionalDetails('');
      setSubmitFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setSubmitFeedback({
        type: 'error',
        message:
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to submit credential updates right now.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (error || !verification) {
    return (
      <ErrorState
        title="Could not load verification status"
        message={error ?? 'Verification data unavailable.'}
        onRetry={loadVerification}
      />
    );
  }

  const meta = VERIFICATION_STATUS_META[verification.verificationStatus];
  const StatusIcon = meta.icon;

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Clinician Credential Verification
              </h2>
              <Badge variant={meta.variant}>
                <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{meta.label}</span>
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Submitted on {new Date(verification.submittedAt).toLocaleString()}
              {verification.resubmittedAt &&
                ` · Resubmitted ${new Date(verification.resubmittedAt).toLocaleString()}`}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Controlled by Administrator Review (Phase 5)</span>
          </div>
        </div>

        <div className={`mt-5 rounded-xl border p-4 text-sm leading-relaxed ${meta.bannerTone}`}>
          <p className="font-semibold">{verification.statusMessage}</p>
          {verification.verificationNotes && (
            <p className="mt-2 border-t border-current/15 pt-2 text-xs">
              <strong>Administrator Feedback:</strong> {verification.verificationNotes}
            </p>
          )}
        </div>

        {/* Submitted Credentials Summary */}
        <div className="mt-6">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
            Submitted Credentials
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="text-xs text-slate-500">Specialization</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {verification.credentials.specialization}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Qualification</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {verification.credentials.qualification}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Medical Registration Number</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {verification.credentials.medicalRegistrationNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Years of Experience</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {verification.credentials.experience} years
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Clinic / Hospital Name</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {verification.credentials.clinicName || 'Not provided'}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Resubmission Form (shown only when REJECTED or NEEDS_ADDITIONAL_INFO) */}
      {verification.canResubmit ? (
        <Card padding="lg">
          <h3 className="font-display text-lg font-bold text-slate-900">
            Update &amp; Resubmit Credentials
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Address the administrator feedback above and resubmit your credentials for review.
          </p>

          {submitFeedback && (
            <div
              role={submitFeedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 flex items-start gap-2 rounded-lg border p-3.5 text-xs ${
                submitFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {submitFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{submitFeedback.message}</span>
            </div>
          )}

          <form onSubmit={handleResubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="resubmit-spec"
                label="Specialization"
                options={SPECIALIZATION_OPTIONS}
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                disabled={isSubmitting}
                required
              />
              <Input
                id="resubmit-qual"
                label="Qualification"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="resubmit-reg"
                label="Medical Registration Number"
                value={medicalRegistrationNumber}
                onChange={(e) => setMedicalRegistrationNumber(e.target.value)}
                disabled={isSubmitting}
                required
              />
              <Input
                id="resubmit-exp"
                label="Experience (Years)"
                type="number"
                min={0}
                max={70}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <Input
              id="resubmit-clinic"
              label="Clinic / Hospital Name"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              disabled={isSubmitting}
            />

            <Textarea
              id="resubmit-details"
              label="Response / Clarification for Administrator Review"
              placeholder="Explain the updated credentials or provide the requested additional information..."
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
              disabled={isSubmitting}
              required
            />

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                rightIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                Resubmit for Verification
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <p>
            Verification decisions are issued exclusively by MediSmart AI administrators (Phase 5).
            Doctors cannot self-approve or alter their verification status.
          </p>
        </div>
      )}
    </div>
  );
}
