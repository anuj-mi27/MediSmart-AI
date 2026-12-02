import { useCallback, useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { AccountStatusBadge } from '../../components/admin/StatusBadges';
import { FilterDropdown, Pagination, SearchBar } from '../../components/admin/TableControls';
import { UserTable } from '../../components/admin/UserTable';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  adminApi,
  type AdminUserDetail,
  type AdminUserRow,
  type PaginationMeta,
} from '../../services/adminApi';
import { ApiRequestError } from '../../services/authApi';

export function AdminUsersPage() {
  useDocumentTitle('User Management');
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Profile modal
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserDetail | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Suspend / Reactivate modal
  const [statusTarget, setStatusTarget] = useState<{
    user: AdminUserRow;
    nextStatus: 'ACTIVE' | 'SUSPENDED';
  } | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getUsers({ q: search, filter, sort, page, limit: 15 });
      setUsers(res.users);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setIsLoading(false);
    }
  }, [search, filter, sort, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleViewProfile = async (row: AdminUserRow) => {
    setLoadingProfile(true);
    try {
      const res = await adminApi.getUserById(row.id);
      setSelectedUserDetail(res.user);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    setStatusError(null);

    if (statusTarget.nextStatus === 'SUSPENDED' && suspendReason.trim().length < 5) {
      setStatusError('Please provide a suspension reason of at least 5 characters.');
      return;
    }

    setUpdatingStatus(true);
    try {
      const res = await adminApi.updateUserStatus(statusTarget.user.id, {
        accountStatus: statusTarget.nextStatus,
        reason: statusTarget.nextStatus === 'SUSPENDED' ? suspendReason.trim() : undefined,
      });
      setFeedback(res.message);
      setStatusTarget(null);
      setSuspendReason('');
      await loadUsers();
    } catch (err) {
      setStatusError(
        err instanceof ApiRequestError ? err.message : 'Unable to update account status.'
      );
    } finally {
      setUpdatingStatus(false);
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
            placeholder="Search by name, email, or phone..."
            label="Search users"
          />
          <div className="flex flex-wrap items-center gap-3">
            <FilterDropdown
              id="users-filter"
              label="Filter"
              value={filter}
              onChange={(val) => {
                setFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'All Users', value: 'ALL' },
                { label: 'Patients', value: 'PATIENT' },
                { label: 'Doctors', value: 'DOCTOR' },
                { label: 'Active', value: 'ACTIVE' },
                { label: 'Suspended', value: 'SUSPENDED' },
              ]}
            />
            <FilterDropdown
              id="users-sort"
              label="Sort"
              value={sort}
              onChange={(val) => {
                setSort(val);
                setPage(1);
              }}
              options={[
                { label: 'Newest First', value: 'newest' },
                { label: 'Oldest First', value: 'oldest' },
                { label: 'Name (A–Z)', value: 'name' },
                { label: 'Role', value: 'role' },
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
            <ErrorState title="Could not load users" message={error} onRetry={loadUsers} />
          </div>
        ) : isLoading ? (
          <div className="p-6">
            <LoadingSkeleton rows={5} />
          </div>
        ) : users.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No users match your filters"
              description="Try adjusting the search term or status filter."
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setFilter('ALL');
                setPage(1);
              }}
            />
          </div>
        ) : (
          <>
            <UserTable
              users={users}
              currentAdminId={currentAdmin?.id ?? ''}
              onViewProfile={handleViewProfile}
              onSuspend={(u) => {
                setSuspendReason('');
                setStatusError(null);
                setStatusTarget({ user: u, nextStatus: 'SUSPENDED' });
              }}
              onReactivate={(u) => {
                setSuspendReason('');
                setStatusError(null);
                setStatusTarget({ user: u, nextStatus: 'ACTIVE' });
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

      {/* View User Profile Modal */}
      <Modal
        isOpen={Boolean(selectedUserDetail) || loadingProfile}
        onClose={() => setSelectedUserDetail(null)}
        title={selectedUserDetail?.fullName ?? 'Loading profile...'}
        subtitle={selectedUserDetail ? `${selectedUserDetail.role} · ${selectedUserDetail.email}` : ''}
      >
        {loadingProfile ? (
          <LoadingSkeleton rows={3} />
        ) : (
          selectedUserDetail && (
            <div className="space-y-4 text-sm text-slate-700">
              <div className="flex flex-wrap gap-2">
                <Badge variant="navy">{selectedUserDetail.role}</Badge>
                <AccountStatusBadge status={selectedUserDetail.accountStatus} />
                <Badge variant={selectedUserDetail.emailVerified ? 'emerald' : 'amber'}>
                  Email {selectedUserDetail.emailVerified ? 'Verified' : 'Pending'}
                </Badge>
                <Badge variant={selectedUserDetail.phoneVerified ? 'emerald' : 'amber'}>
                  Phone {selectedUserDetail.phoneVerified ? 'Verified' : 'Pending'}
                </Badge>
              </div>
              <p>
                <strong>Phone:</strong> {selectedUserDetail.phone}
              </p>
              <p>
                <strong>Registered:</strong>{' '}
                {new Date(selectedUserDetail.createdAt).toLocaleString()}
              </p>
              {selectedUserDetail.suspendedReason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                  <strong>Suspension Reason:</strong> {selectedUserDetail.suspendedReason}
                </div>
              )}
              {selectedUserDetail.doctorProfile && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p>
                    <strong>Specialization:</strong>{' '}
                    {selectedUserDetail.doctorProfile.specialization}
                  </p>
                  <p className="mt-1">
                    <strong>Reg. Number:</strong>{' '}
                    {selectedUserDetail.doctorProfile.medicalRegistrationNumber}
                  </p>
                  <p className="mt-1">
                    <strong>Doctor Verification:</strong>{' '}
                    {selectedUserDetail.doctorProfile.verificationStatus}
                  </p>
                </div>
              )}
              <div className="flex justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => setSelectedUserDetail(null)}>
                  Close
                </Button>
              </div>
            </div>
          )
        )}
      </Modal>

      {/* Suspend / Reactivate Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatusChange}
        isLoading={updatingStatus}
        tone={statusTarget?.nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}
        title={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? `Suspend ${statusTarget.user.fullName}?`
            : `Reactivate ${statusTarget?.user.fullName ?? ''}?`
        }
        description={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? 'Suspending this account immediately revokes all active sessions, blocks restricted platform features, and logs an audit entry.'
            : 'Reactivating restores this account to active or pending-verification access depending on its email/phone verification state.'
        }
        confirmLabel={
          statusTarget?.nextStatus === 'SUSPENDED' ? 'Confirm Suspension' : 'Confirm Reactivation'
        }
      >
        {statusError && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
            {statusError}
          </p>
        )}
        {statusTarget?.nextStatus === 'SUSPENDED' && (
          <Textarea
            id="suspend-reason-input"
            label="Suspension Reason (Required)"
            placeholder="Explain why this account is being suspended..."
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            required
            className="min-h-[84px]"
          />
        )}
      </ConfirmationDialog>
    </div>
  );
}
