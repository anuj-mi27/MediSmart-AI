import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Stethoscope } from 'lucide-react';
import { DoctorTable } from '../../components/admin/DoctorTable';
import { AccountStatusBadge, VerificationStatusBadge } from '../../components/admin/StatusBadges';
import { FilterDropdown, Pagination, SearchBar } from '../../components/admin/TableControls';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  adminApi,
  type AdminDoctorDetail,
  type AdminDoctorRow,
  type PaginationMeta,
} from '../../services/adminApi';
import { ApiRequestError } from '../../services/authApi';

export function AdminDoctorsPage() {
  useDocumentTitle('Doctor Management');
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState<AdminDoctorRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('ALL');
  const [accountStatus, setAccountStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Detail modal
  const [detailDoctor, setDetailDoctor] = useState<AdminDoctorDetail | null>(null);

  // Action modal (approve / reject / request_info / suspend / reactivate)
  const [actionState, setActionState] = useState<{
    type: 'approve' | 'reject' | 'request_info' | 'suspend' | 'reactivate';
    doctor: AdminDoctorRow;
  } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [processingAction, setProcessingAction] = useState(false);

  const loadDoctors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getDoctors({
        q: search,
        verificationStatus,
        accountStatus,
        page,
        limit: 15,
      });
      setDoctors(res.doctors);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load doctors.');
    } finally {
      setIsLoading(false);
    }
  }, [search, verificationStatus, accountStatus, page]);

  useEffect(() => {
    void loadDoctors();
  }, [loadDoctors]);

  const handleViewProfile = async (doc: AdminDoctorRow) => {
    const res = await adminApi.getDoctorById(doc.userId);
    setDetailDoctor(res.doctor);
  };

  const handleConfirmAction = async () => {
    if (!actionState) return;
    setActionError(null);

    const requiresReason =
      actionState.type === 'reject' ||
      actionState.type === 'request_info' ||
      actionState.type === 'suspend';

    if (requiresReason && reasonInput.trim().length < 5) {
      setActionError('Please enter a clear reason (at least 5 characters).');
      return;
    }

    setProcessingAction(true);
    try {
      let message = '';
      if (actionState.type === 'approve') {
        const res = await adminApi.verifyDoctor(
          actionState.doctor.userId,
          reasonInput.trim() || undefined
        );
        message = res.message;
      } else if (actionState.type === 'reject') {
        const res = await adminApi.rejectDoctor(actionState.doctor.userId, reasonInput.trim());
        message = res.message;
      } else if (actionState.type === 'request_info') {
        const res = await adminApi.requestDoctorInformation(
          actionState.doctor.userId,
          reasonInput.trim()
        );
        message = res.message;
      } else if (actionState.type === 'suspend') {
        const res = await adminApi.updateUserStatus(actionState.doctor.userId, {
          accountStatus: 'SUSPENDED',
          reason: reasonInput.trim(),
        });
        message = res.message;
      } else {
        const res = await adminApi.updateUserStatus(actionState.doctor.userId, {
          accountStatus: 'ACTIVE',
        });
        message = res.message;
      }

      setFeedback(message);
      setActionState(null);
      setReasonInput('');
      await loadDoctors();
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Unable to complete action.'
      );
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="md">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchBar
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search by doctor name, specialization, or reg. number..."
            label="Search doctors"
          />
          <div className="flex flex-wrap items-center gap-3">
            <FilterDropdown
              id="doc-ver-filter"
              label="Verification"
              value={verificationStatus}
              onChange={(val) => {
                setVerificationStatus(val);
                setPage(1);
              }}
              options={[
                { label: 'All Statuses', value: 'ALL' },
                { label: 'Pending', value: 'PENDING' },
                { label: 'Verified', value: 'VERIFIED' },
                { label: 'Needs Info', value: 'NEEDS_ADDITIONAL_INFO' },
                { label: 'Rejected', value: 'REJECTED' },
              ]}
            />
            <FilterDropdown
              id="doc-acc-filter"
              label="Account"
              value={accountStatus}
              onChange={(val) => {
                setAccountStatus(val);
                setPage(1);
              }}
              options={[
                { label: 'All Accounts', value: 'ALL' },
                { label: 'Active', value: 'ACTIVE' },
                { label: 'Pending Verification', value: 'PENDING_VERIFICATION' },
                { label: 'Suspended', value: 'SUSPENDED' },
              ]}
            />
          </div>
        </div>
      </Card>

      {feedback && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        {error ? (
          <div className="p-6">
            <ErrorState title="Could not load doctors" message={error} onRetry={loadDoctors} />
          </div>
        ) : isLoading ? (
          <div className="p-6">
            <LoadingSkeleton rows={5} />
          </div>
        ) : doctors.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No doctors match your filters"
              description="Adjust your search query or status filters."
              icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setVerificationStatus('ALL');
                setAccountStatus('ALL');
                setPage(1);
              }}
            />
          </div>
        ) : (
          <>
            <DoctorTable
              doctors={doctors}
              onViewProfile={handleViewProfile}
              onReviewCredentials={(doc) =>
                navigate(`/admin/verification?doctorId=${encodeURIComponent(doc.userId)}`)
              }
              onApprove={(doc) => {
                setReasonInput('');
                setActionError(null);
                setActionState({ type: 'approve', doctor: doc });
              }}
              onReject={(doc) => {
                setReasonInput('');
                setActionError(null);
                setActionState({ type: 'reject', doctor: doc });
              }}
              onRequestInfo={(doc) => {
                setReasonInput('');
                setActionError(null);
                setActionState({ type: 'request_info', doctor: doc });
              }}
              onToggleSuspend={(doc) => {
                setReasonInput('');
                setActionError(null);
                setActionState({
                  type: doc.accountStatus === 'SUSPENDED' ? 'reactivate' : 'suspend',
                  doctor: doc,
                });
              }}
            />
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      <Modal
        isOpen={Boolean(detailDoctor)}
        onClose={() => setDetailDoctor(null)}
        title={detailDoctor?.fullName ?? 'Doctor Profile'}
        subtitle={detailDoctor ? `${detailDoctor.specialization} · ${detailDoctor.qualification}` : ''}
        maxWidthClass="max-w-xl"
      >
        {detailDoctor && (
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex flex-wrap gap-2">
              <VerificationStatusBadge status={detailDoctor.verificationStatus} />
              <AccountStatusBadge status={detailDoctor.accountStatus} />
            </div>
            <p>
              <strong>Medical Reg #:</strong>{' '}
              <span className="font-mono">{detailDoctor.medicalRegistrationNumber}</span>
            </p>
            <p>
              <strong>Experience:</strong> {detailDoctor.experience} years
            </p>
            <p>
              <strong>Clinic:</strong> {detailDoctor.clinicName || 'Not provided'}
            </p>
            <p>
              <strong>Biography:</strong> {detailDoctor.biography || 'Not provided'}
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" size="sm" onClick={() => setDetailDoctor(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const id = detailDoctor.userId;
                  setDetailDoctor(null);
                  navigate(`/admin/verification?doctorId=${encodeURIComponent(id)}`);
                }}
              >
                Open Full Review
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(actionState)}
        onClose={() => setActionState(null)}
        onConfirm={handleConfirmAction}
        isLoading={processingAction}
        tone={
          actionState?.type === 'reject' || actionState?.type === 'suspend' ? 'danger' : 'primary'
        }
        title={
          actionState?.type === 'approve'
            ? `Approve ${actionState.doctor.fullName}?`
            : actionState?.type === 'reject'
              ? `Reject ${actionState.doctor.fullName}?`
              : actionState?.type === 'request_info'
                ? `Request Info from ${actionState.doctor.fullName}`
                : actionState?.type === 'suspend'
                  ? `Suspend ${actionState.doctor.fullName}?`
                  : `Reactivate ${actionState?.doctor.fullName ?? ''}?`
        }
        description={
          actionState?.type === 'approve'
            ? 'Approving verifies this clinician profile, grants verified doctor privileges, and logs an audit entry.'
            : actionState?.type === 'reject'
              ? 'Provide a clear rejection reason. The clinician will be notified and allowed to resubmit updated credentials.'
              : actionState?.type === 'request_info'
                ? 'Specify what additional information or documentation is required from this clinician.'
                : actionState?.type === 'suspend'
                  ? 'Suspending immediately invalidates active sessions and blocks platform access.'
                  : 'Reactivate this clinician account.'
        }
        confirmLabel="Confirm Action"
      >
        {actionError && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
            {actionError}
          </p>
        )}
        {actionState && actionState.type !== 'reactivate' && (
          <Textarea
            id="doctor-action-reason"
            label={actionState.type === 'approve' ? 'Review Note (Optional)' : 'Reason (Required)'}
            placeholder={
              actionState.type === 'approve'
                ? 'Optional approval note...'
                : 'Provide clear explanation...'
            }
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            required={actionState.type !== 'approve'}
            className="min-h-[84px]"
          />
        )}
      </ConfirmationDialog>
    </div>
  );
}
