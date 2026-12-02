import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Eye, Lock } from 'lucide-react';
import { FilterDropdown, Pagination, SearchBar } from '../../components/admin/TableControls';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  adminApi,
  type AdminAppointmentRow,
  type PaginationMeta,
} from '../../services/adminApi';
import { bookingApi, type AppointmentDetail } from '../../services/bookingApi';

export function AdminAppointmentsPage() {
  useDocumentTitle('Platform Appointments');

  const [appointments, setAppointments] = useState<AdminAppointmentRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AppointmentDetail | null>(null);

  const loadAppointments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAppointments({
        q: search,
        status,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        limit: 15,
      });
      setAppointments(res.appointments);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setIsLoading(false);
    }
  }, [search, status, fromDate, toDate, page]);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const openDetails = async (id: string) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedDetail(null);
    try {
      const res = await bookingApi.getAdminAppointmentById(id);
      setSelectedDetail(res.appointment);
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to load appointment details.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
        <span>
          <strong>Operational Oversight &amp; Clinical Privacy:</strong> Administrative
          appointment management displays scheduling and status metadata only. Private
          consultation notes remain restricted to clinician and patient workflows.
        </span>
      </div>

      <Card padding="md">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search patient, doctor, specialty, or booking ID..."
            />
          </div>
          <FilterDropdown
            id="admin-apt-status"
            label="Status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { label: 'All Statuses', value: 'ALL' },
              { label: 'Pending Approval', value: 'PENDING' },
              { label: 'Upcoming (Confirmed)', value: 'UPCOMING' },
              { label: 'Completed', value: 'COMPLETED' },
              { label: 'Cancelled', value: 'CANCELLED' },
              { label: 'Declined', value: 'REJECTED' },
            ]}
          />
          <Input
            id="admin-apt-from"
            label="From Date"
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />
          <Input
            id="admin-apt-to"
            label="To Date"
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState
          title="Unable to load appointments"
          message={error}
          onRetry={loadAppointments}
        />
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="h-6 w-6" aria-hidden="true" />}
          title="No appointments found"
          description="Booked appointments matching your search, status, or date range filters appear here."
        />
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Scheduled Date</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {appointments.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {apt.id.slice(-10)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {apt.patientName}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{apt.doctorName}</p>
                      <p className="text-xs text-slate-500">{apt.specialization}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p>{new Date(apt.appointmentDate).toLocaleDateString()}</p>
                      <p className="text-slate-500">{apt.timeLabel}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {apt.consultationType || apt.mode}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          apt.status === 'UPCOMING'
                            ? 'teal'
                            : apt.status === 'PENDING'
                              ? 'amber'
                              : apt.status === 'COMPLETED'
                                ? 'emerald'
                                : 'neutral'
                        }
                        className={
                          apt.status === 'REJECTED'
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : undefined
                        }
                      >
                        {apt.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openDetails(apt.id)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3">
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </div>
        </Card>
      )}

      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Appointment Metadata"
        subtitle="Scheduling and audit overview (clinical consultation notes are excluded)."
      >
        {detailLoading ? (
          <LoadingSkeleton rows={3} />
        ) : detailError ? (
          <ErrorState
            title="Could not load metadata"
            message={detailError}
            onRetry={() => setDetailModalOpen(false)}
          />
        ) : selectedDetail ? (
          <div className="space-y-3 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <Badge
                variant={
                  selectedDetail.status === 'UPCOMING'
                    ? 'teal'
                    : selectedDetail.status === 'PENDING'
                      ? 'amber'
                      : selectedDetail.status === 'COMPLETED'
                        ? 'emerald'
                        : 'neutral'
                }
                className={
                  selectedDetail.status === 'REJECTED'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : undefined
                }
              >
                {selectedDetail.status}
              </Badge>
              <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-800">
                {selectedDetail.id}
              </code>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p>
                <strong className="text-slate-900">Patient:</strong>{' '}
                {selectedDetail.patientName}
              </p>
              <p>
                <strong className="text-slate-900">Doctor:</strong>{' '}
                {selectedDetail.doctorName} ({selectedDetail.specialization})
              </p>
              {selectedDetail.clinicName && (
                <p>
                  <strong className="text-slate-900">Clinic:</strong>{' '}
                  {selectedDetail.clinicName}
                </p>
              )}
              <p>
                <strong className="text-slate-900">Scheduled:</strong>{' '}
                {new Date(selectedDetail.appointmentDate).toLocaleDateString()} &bull;{' '}
                {selectedDetail.timeLabel} ({selectedDetail.durationMinutes} min,{' '}
                {selectedDetail.timezone})
              </p>
              <p>
                <strong className="text-slate-900">Consultation Type:</strong>{' '}
                {selectedDetail.consultationType || selectedDetail.mode}
              </p>
              <p>
                <strong className="text-slate-900">Reschedules:</strong>{' '}
                {selectedDetail.rescheduledCount}
              </p>
              {selectedDetail.cancellationReason && (
                <p className="text-rose-700">
                  <strong>Cancellation Reason:</strong>{' '}
                  {selectedDetail.cancellationReason}
                </p>
              )}
              {selectedDetail.rejectionReason && (
                <p className="text-rose-700">
                  <strong>Decline Reason:</strong> {selectedDetail.rejectionReason}
                </p>
              )}
              <p>
                <strong className="text-slate-900">Created:</strong>{' '}
                {new Date(selectedDetail.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" onClick={() => setDetailModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
