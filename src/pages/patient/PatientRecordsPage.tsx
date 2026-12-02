import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileStack,
  FolderHeart,
  HardDrive,
  Lock,
  Search,
  Share2,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { MedicalRecordCard } from '../../components/patient/MedicalRecordCard';
import { RecordPermissionsPanel } from '../../components/patient/RecordPermissionsPanel';
import { RecordUploadModal } from '../../components/patient/RecordUploadModal';
import { RecordPreviewModal } from '../../components/records/RecordPreviewModal';
import { Pagination } from '../../components/admin/TableControls';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { MedicalRecordCategory } from '../../services/patientApi';
import {
  fetchAuthorizedRecordBlob,
  formatFileSize,
  RECORD_CATEGORY_META,
  recordsApi,
  type AssociatedAppointmentOption,
  type AssociatedDoctorOption,
  type MedicalRecordItem,
  type MedicalRecordsStats,
} from '../../services/recordsApi';
import { cn } from '../../utils/cn';

const CATEGORY_FILTER_OPTIONS = [
  { label: 'All Categories', value: 'ALL' },
  ...(Object.keys(RECORD_CATEGORY_META) as MedicalRecordCategory[]).map((cat) => ({
    label: RECORD_CATEGORY_META[cat].label,
    value: cat,
  })),
];

export function PatientRecordsPage() {
  useDocumentTitle('Medical Records');

  const [activeTab, setActiveTab] = useState<'DOCUMENTS' | 'PERMISSIONS'>('DOCUMENTS');
  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [stats, setStats] = useState<MedicalRecordsStats>({
    totalRecords: 0,
    totalBytes: 0,
    sharedRecordsCount: 0,
    activeDoctorGrantsCount: 0,
    categoriesBreakdown: {},
  });
  const [associatedDoctors, setAssociatedDoctors] = useState<AssociatedDoctorOption[]>([]);
  const [associatedAppointments, setAssociatedAppointments] = useState<
    AssociatedAppointmentOption[]
  >([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Filters & sort
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewRecord, setPreviewRecord] = useState<MedicalRecordItem | null>(null);

  const [editTarget, setEditTarget] = useState<MedicalRecordItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<MedicalRecordCategory>('GENERAL');
  const [editDescription, setEditDescription] = useState('');
  const [editDoctorId, setEditDoctorId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MedicalRecordItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await recordsApi.listPatientRecords({
        q: searchQuery.trim() || undefined,
        category: categoryFilter,
        doctorId: doctorFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy,
        page,
        limit: 10,
      });
      setRecords(res.records);
      setStats(res.stats);
      setAssociatedDoctors(res.associatedDoctors);
      setAssociatedAppointments(res.associatedAppointments);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load medical records.');
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, categoryFilter, doctorFilter, fromDate, toDate, sortBy, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRecords();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadRecords]);

  const handleDownload = async (record: MedicalRecordItem) => {
    try {
      const { blob, filename } = await fetchAuthorizedRecordBlob(
        `/api/patient/records/${encodeURIComponent(record.id)}/download`,
        'attachment'
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download document.');
    }
  };

  const openEditModal = (rec: MedicalRecordItem) => {
    setPreviewRecord(null);
    setEditTarget(rec);
    setEditTitle(rec.title);
    setEditCategory(rec.category);
    setEditDescription(rec.description || '');
    setEditDoctorId(rec.doctorId || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setIsSavingEdit(true);
    setEditError(null);
    try {
      const res = await recordsApi.updatePatientRecordMetadata(editTarget.id, {
        title: editTitle.trim(),
        category: editCategory,
        description: editDescription.trim() || null,
        doctorId: editDoctorId || null,
      });
      setNotice(res.message);
      setEditTarget(null);
      await loadRecords();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to update document metadata.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await recordsApi.deletePatientRecord(deleteTarget.id);
      setNotice(res.message);
      setDeleteTarget(null);
      setPreviewRecord(null);
      await loadRecords();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete medical record.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">Medical Records</h1>
            <p className="mt-1 text-sm text-slate-600">
              Securely organize and access your health documents.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setUploadOpen(true)}
            className="shrink-0 whitespace-nowrap"
          >
            Upload Document
          </Button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            Documents are stored in private server storage with content-signature checks,
            never exposed via public URLs, and shared with clinicians strictly by visit
            association or your explicit consent.
          </span>
        </div>
      </Card>

      {/* Real Statistics Bar */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Records</span>
            <FileStack className="h-4 w-4 text-teal-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.totalRecords}
          </p>
        </Card>
        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Vault Storage Used</span>
            <HardDrive className="h-4 w-4 text-teal-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatFileSize(stats.totalBytes)}
          </p>
        </Card>
        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Shared Records</span>
            <Share2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.sharedRecordsCount}
          </p>
        </Card>
        <Card padding="md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Active Doctor Grants</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.activeDoctorGrantsCount}
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-white p-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'DOCUMENTS'}
            onClick={() => setActiveTab('DOCUMENTS')}
            className={cn(
              'rounded-md px-4 py-2 text-xs font-semibold transition-colors',
              activeTab === 'DOCUMENTS'
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            )}
          >
            My Documents ({stats.totalRecords})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PERMISSIONS'}
            onClick={() => setActiveTab('PERMISSIONS')}
            className={cn(
              'rounded-md px-4 py-2 text-xs font-semibold transition-colors',
              activeTab === 'PERMISSIONS'
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            )}
          >
            Sharing &amp; Permissions ({stats.activeDoctorGrantsCount})
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'PERMISSIONS' ? (
        <RecordPermissionsPanel
          records={records}
          onPermissionsChanged={() => void loadRecords()}
        />
      ) : (
        <>
          {/* Search, Filters & Sort */}
          <Card padding="md">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-7">
              <div className="lg:col-span-2">
                <label
                  htmlFor="patient-records-search"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Search documents
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="patient-records-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Title, description, filename, category..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <Select
                label="Category"
                id="records-filter-category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                options={CATEGORY_FILTER_OPTIONS}
              />

              <Select
                label="Associated Doctor"
                id="records-filter-doctor"
                value={doctorFilter}
                onChange={(e) => {
                  setDoctorFilter(e.target.value);
                  setPage(1);
                }}
                options={[
                  { label: 'All Doctors', value: '' },
                  ...associatedDoctors.map((d) => ({
                    label: d.fullName,
                    value: d.doctorId,
                  })),
                ]}
              />

              <Input
                label="From Date"
                id="records-filter-from"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />

              <Input
                label="To Date"
                id="records-filter-to"
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />

              <Select
                label="Sort By"
                id="records-sort-by"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as 'newest' | 'oldest' | 'name');
                  setPage(1);
                }}
                options={[
                  { label: 'Newest First', value: 'newest' },
                  { label: 'Oldest First', value: 'oldest' },
                  { label: 'Document Name (A–Z)', value: 'name' },
                ]}
              />
            </div>
          </Card>

          {/* Document Collection */}
          {error ? (
            <ErrorState
              title="Could not load records"
              message={error}
              onRetry={loadRecords}
            />
          ) : isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : records.length === 0 ? (
            <EmptyState
              title="No medical records found"
              description="Upload PDF lab reports, prescriptions, vaccination records, or medical imaging documents to build your secure personal vault."
              icon={<FolderHeart className="h-5 w-5" aria-hidden="true" />}
              actionLabel="Upload First Document"
              onAction={() => setUploadOpen(true)}
            />
          ) : (
            <div className="space-y-4">
              <div className="space-y-3">
                {records.map((rec) => (
                  <MedicalRecordCard
                    key={rec.id}
                    record={rec}
                    onView={(r) => setPreviewRecord(r as MedicalRecordItem)}
                    onDownload={(r) => void handleDownload(r)}
                    onEdit={openEditModal}
                    onDelete={(r) => {
                      setDeleteTarget(r);
                      setDeleteError(null);
                    }}
                  />
                ))}
              </div>

              {pagination.totalPages > 1 && (
                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  onPageChange={setPage}
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Upload Modal */}
      <RecordUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        associatedDoctors={associatedDoctors}
        associatedAppointments={associatedAppointments}
        onUploaded={(_rec, message) => {
          setUploadOpen(false);
          setNotice(message);
          setPage(1);
          void loadRecords();
        }}
      />

      {/* Preview & Details Modal */}
      <RecordPreviewModal
        record={previewRecord}
        downloadEndpoint={
          previewRecord
            ? `/api/patient/records/${encodeURIComponent(previewRecord.id)}/download`
            : null
        }
        onClose={() => setPreviewRecord(null)}
        onEdit={openEditModal}
        onDelete={(rec) => {
          setDeleteTarget(rec);
          setDeleteError(null);
        }}
      />

      {/* Edit Metadata Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => !isSavingEdit && setEditTarget(null)}
        title="Edit Document Metadata"
        subtitle={editTarget?.originalFilename}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{editError}</span>
            </div>
          )}
          <Input
            label="Document Title"
            id="edit-record-title"
            type="text"
            required
            minLength={2}
            maxLength={160}
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />
          <Select
            label="Category"
            id="edit-record-category"
            value={editCategory}
            onChange={(e) => setEditCategory(e.target.value as MedicalRecordCategory)}
            options={(Object.keys(RECORD_CATEGORY_META) as MedicalRecordCategory[]).map(
              (c) => ({ label: RECORD_CATEGORY_META[c].label, value: c })
            )}
          />
          <Select
            label="Associated Doctor"
            id="edit-record-doctor"
            value={editDoctorId}
            onChange={(e) => setEditDoctorId(e.target.value)}
            options={[
              { label: 'No doctor linked', value: '' },
              ...associatedDoctors.map((d) => ({
                label: `${d.fullName} (${d.specialization})`,
                value: d.doctorId,
              })),
            ]}
          />
          <Textarea
            label="Description"
            id="edit-record-description"
            rows={3}
            maxLength={1000}
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={isSavingEdit}
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSavingEdit}>
              Save Metadata
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Delete Medical Record"
        subtitle={deleteTarget?.title}
      >
        <div className="space-y-4 text-sm text-slate-600">
          {deleteError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}
          <p>
            Are you sure you want to delete <strong>{deleteTarget?.title}</strong>? The
            document will be removed from your active records, clinician sharing grants for it
            will be revoked, and the stored file will be purged.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Keep Record
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              Confirm Deletion
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
