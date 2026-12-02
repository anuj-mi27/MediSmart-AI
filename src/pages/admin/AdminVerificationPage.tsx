import { useCallback, useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { VerificationStatusBadge } from '../../components/admin/StatusBadges';
import { VerificationReviewPanel } from '../../components/admin/VerificationReviewPanel';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Textarea } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { AdminLayoutOutletContext } from '../../layouts/AdminLayout';
import { adminApi, type AdminDoctorDetail } from '../../services/adminApi';
import { ApiRequestError } from '../../services/authApi';
import { cn } from '../../utils/cn';

export function AdminVerificationPage() {
  useDocumentTitle('Doctor Verification');
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshAdminShell } = useOutletContext<AdminLayoutOutletContext>();

  const [queue, setQueue] = useState<AdminDoctorDetail[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState<AdminDoctorDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [decisionModal, setDecisionModal] = useState<'approve' | 'reject' | 'request_info' | null>(
    null
  );
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const requestedId = searchParams.get('doctorId');

  const loadQueue = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getPendingVerificationDoctors();
      setQueue(res.doctors);

      if (requestedId) {
        const inQueue = res.doctors.find((d) => d.userId === requestedId);
        if (inQueue) {
          setSelectedDoctor(inQueue);
        } else {
          try {
            const direct = await adminApi.getDoctorById(requestedId);
            setSelectedDoctor(direct.doctor);
          } catch {
            setSelectedDoctor(res.doctors[0] ?? null);
          }
        }
      } else {
        setSelectedDoctor(res.doctors[0] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification queue.');
    } finally {
      setIsLoading(false);
    }
  }, [requestedId]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleSelectDoctor = (doc: AdminDoctorDetail) => {
    setSelectedDoctor(doc);
    setSearchParams({ doctorId: doc.userId }, { replace: true });
    setFeedback(null);
  };

  const handleConfirmDecision = async () => {
    if (!selectedDoctor || !decisionModal) return;
    setModalError(null);

    if (
      (decisionModal === 'reject' || decisionModal === 'request_info') &&
      reason.trim().length < 5
    ) {
      setModalError('Please enter a reason of at least 5 characters.');
      return;
    }

    setIsProcessing(true);
    try {
      let resultMessage = '';
      if (decisionModal === 'approve') {
        const res = await adminApi.verifyDoctor(
          selectedDoctor.userId,
          reason.trim() || undefined
        );
        resultMessage = res.message;
        setSelectedDoctor(res.doctor);
      } else if (decisionModal === 'reject') {
        const res = await adminApi.rejectDoctor(selectedDoctor.userId, reason.trim());
        resultMessage = res.message;
        setSelectedDoctor(res.doctor);
      } else {
        const res = await adminApi.requestDoctorInformation(
          selectedDoctor.userId,
          reason.trim()
        );
        resultMessage = res.message;
        setSelectedDoctor(res.doctor);
      }

      setFeedback(resultMessage);
      setDecisionModal(null);
      setReason('');
      await Promise.all([loadQueue(), refreshAdminShell()]);
    } catch (err) {
      setModalError(
        err instanceof ApiRequestError ? err.message : 'Unable to save verification decision.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) {
    return (
      <ErrorState
        title="Could not load doctor verification queue"
        message={error}
        onRetry={loadQueue}
      />
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      {queue.length === 0 && !selectedDoctor ? (
        <EmptyState
          title="Verification queue is clear"
          description="No pending, rejected, or info-requested clinician submissions require review right now."
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Queue selector */}
          <Card padding="sm" className="lg:col-span-4 h-fit">
            <div className="border-b border-slate-100 px-3 py-2.5">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Verification Queue ({queue.length})
              </h2>
            </div>

            {queue.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">No pending reviews in queue.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {queue.map((doc) => {
                  const active = selectedDoctor?.userId === doc.userId;
                  return (
                    <li key={doc.userId}>
                      <button
                        type="button"
                        onClick={() => handleSelectDoctor(doc)}
                        className={cn(
                          'w-full rounded-lg border p-3 text-left transition-colors cursor-pointer',
                          active
                            ? 'border-teal-500 bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-display text-sm font-bold text-slate-900">
                            {doc.fullName}
                          </span>
                          <VerificationStatusBadge status={doc.verificationStatus} />
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {doc.specialization} · {doc.medicalRegistrationNumber}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Review panel */}
          <div className="lg:col-span-8">
            {selectedDoctor ? (
              <VerificationReviewPanel
                doctor={selectedDoctor}
                isProcessing={isProcessing}
                onApprove={() => {
                  setReason('');
                  setModalError(null);
                  setDecisionModal('approve');
                }}
                onReject={() => {
                  setReason('');
                  setModalError(null);
                  setDecisionModal('reject');
                }}
                onRequestInfo={() => {
                  setReason('');
                  setModalError(null);
                  setDecisionModal('request_info');
                }}
              />
            ) : (
              <EmptyState
                title="Select a doctor to review"
                description="Choose a clinician submission from the verification queue."
              />
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        isOpen={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        onConfirm={handleConfirmDecision}
        isLoading={isProcessing}
        tone={decisionModal === 'reject' ? 'danger' : 'primary'}
        title={
          decisionModal === 'approve'
            ? `Approve ${selectedDoctor?.fullName ?? 'Doctor'}?`
            : decisionModal === 'reject'
              ? `Reject ${selectedDoctor?.fullName ?? 'Doctor'}?`
              : `Request Additional Information`
        }
        description={
          decisionModal === 'approve'
            ? 'Approving grants verified clinician status, records your admin ID and timestamp, notifies the doctor, and logs an audit entry.'
            : decisionModal === 'reject'
              ? 'Provide a clear rejection reason. The clinician will be notified and permitted to resubmit updated credentials.'
              : 'Describe the additional information or verification details required from the clinician.'
        }
        confirmLabel={
          decisionModal === 'approve'
            ? 'Confirm Approval'
            : decisionModal === 'reject'
              ? 'Confirm Rejection'
              : 'Send Request'
        }
      >
        {modalError && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
            {modalError}
          </p>
        )}
        <Textarea
          id="verification-decision-reason"
          label={decisionModal === 'approve' ? 'Review Note (Optional)' : 'Reason / Instructions'}
          placeholder={
            decisionModal === 'approve'
              ? 'Optional verification note...'
              : 'Enter required explanation...'
          }
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required={decisionModal !== 'approve'}
          className="min-h-[88px]"
        />
      </ConfirmationDialog>
    </div>
  );
}
