import { useCallback, useEffect, useState } from 'react';
import { Activity, Lock } from 'lucide-react';
import { AuditLogTable } from '../../components/admin/AuditLogTable';
import { FilterDropdown, Pagination, SearchBar } from '../../components/admin/TableControls';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { adminApi, type AdminAuditLogRow, type PaginationMeta } from '../../services/adminApi';

export function AdminActivityPage() {
  useDocumentTitle('Platform Activity & Audit Logs');

  const [logs, setLogs] = useState<AdminAuditLogRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAuditLogs({
        q: search,
        eventType,
        fromDate,
        toDate,
        page,
        limit: 15,
      });
      setLogs(res.logs);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setIsLoading(false);
    }
  }, [search, eventType, fromDate, toDate, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
        <span>
          <strong>Immutable Audit Trail:</strong> Events are generated exclusively by the backend
          and cannot be edited from the frontend. Passwords, OTPs, and verification tokens are never
          logged.
        </span>
      </div>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search action, actor, or target..."
              label="Search audit logs"
            />
          </div>

          <div className="lg:col-span-3">
            <FilterDropdown
              id="audit-event-type"
              label="Type"
              value={eventType}
              onChange={(val) => {
                setEventType(val);
                setPage(1);
              }}
              options={[
                { label: 'All Types', value: 'ALL' },
                { label: 'Admin Actions', value: 'ADMIN' },
                { label: 'Verification', value: 'VERIFICATION' },
                { label: 'Account Changes', value: 'ACCOUNT' },
                { label: 'Security Events', value: 'SECURITY' },
                { label: 'Authentication', value: 'AUTH' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-4">
            <Input
              id="audit-from-date"
              label="From"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
            <Input
              id="audit-to-date"
              label="To"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        {error ? (
          <div className="p-6">
            <ErrorState title="Could not load audit logs" message={error} onRetry={loadLogs} />
          </div>
        ) : isLoading ? (
          <div className="p-6">
            <LoadingSkeleton rows={5} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No audit events found"
              description="Adjust your search query, event type, or date range."
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setEventType('ALL');
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
            />
          </div>
        ) : (
          <>
            <AuditLogTable logs={logs} />
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>
    </div>
  );
}
