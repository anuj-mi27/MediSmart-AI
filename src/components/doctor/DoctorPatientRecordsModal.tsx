import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Lock,
  UploadCloud,
} from 'lucide-react';
import type { MedicalRecordCategory } from '../../services/patientApi';
import {
  fetchAuthorizedRecordBlob,
  formatFileSize,
  RECORD_CATEGORY_META,
  recordsApi,
  type DoctorPatientRecordsResponse,
  type MedicalRecordItem,
} from '../../services/recordsApi';
import { RecordPreviewModal } from '../records/RecordPreviewModal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../ui/StateFeedback';

interface DoctorPatientRecordsModalProps {
  patientId: string | null;
  patientName: string;
  subtitle?: string;
  onClose: () => void;
}

const DOCTOR_UPLOAD_CATEGORIES: Array<{ label: string; value: MedicalRecordCategory }> = [
  { label: 'Consultation Documents', value: 'CONSULTATION' },
  { label: 'Prescriptions', value: 'PRESCRIPTION' },
  { label: 'Laboratory Reports', value: 'LABORATORY' },
  { label: 'Discharge Summaries', value: 'DISCHARGE_SUMMARY' },
  { label: 'Medical Imaging', value: 'IMAGING' },
  { label: 'Other Documents', value: 'GENERAL' },
];

export function DoctorPatientRecordsModal({
  patientId,
  patientName,
  subtitle = 'Authorized Clinician View',
  onClose,
}: DoctorPatientRecordsModalProps) {
  const [data, setData] = useState<DoctorPatientRecordsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [previewRecord, setPreviewRecord] = useState<MedicalRecordItem | null>(null);

  // Consultation upload form toggle
  const [uploadFormOpen, setUploadFormOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<MedicalRecordCategory>('CONSULTATION');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const loadPatientRecords = useCallback(async () => {
    if (!patientId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await recordsApi.listDoctorPatientRecords(patientId);
      setData(res);
      setAppointmentId((prev) => prev || res.appointments[0]?.id || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load authorized medical records for this patient.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    if (patientId) {
      setUploadFormOpen(false);
      setNotice(null);
      void loadPatientRecords();
    } else {
      setData(null);
    }
  }, [patientId, loadPatientRecords]);

  const handleDownload = async (rec: MedicalRecordItem) => {
    try {
      const { blob, filename } = await fetchAuthorizedRecordBlob(
        `/api/doctor/records/${encodeURIComponent(rec.id)}/download`,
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

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!/\.(pdf|jpg|jpeg|png)$/i.test(file.name)) {
      setUploadError('Only PDF, JPG, JPEG, and PNG documents are permitted.');
      setSelectedFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Document exceeds the 10 MB security limit.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!patientId || !selectedFile) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(10);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('category', category);
    if (title.trim()) formData.append('title', title.trim());
    if (description.trim()) formData.append('description', description.trim());
    if (appointmentId) formData.append('appointmentId', appointmentId);

    try {
      const res = await recordsApi.uploadDoctorPatientRecord(
        patientId,
        formData,
        (pct) => setUploadProgress(pct)
      );
      setNotice(res.message);
      setSelectedFile(null);
      setTitle('');
      setDescription('');
      setUploadFormOpen(false);
      await loadPatientRecords();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Consultation document upload failed.'
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <>
      <Modal
        isOpen={Boolean(patientId) && !previewRecord}
        onClose={onClose}
        title={patientName}
        subtitle={subtitle}
        maxWidthClass="max-w-3xl"
      >
        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorState
            title="Access restricted or unavailable"
            message={error}
            onRetry={loadPatientRecords}
          />
        ) : data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <span>
                  Showing <strong>{data.authorizationSummary.authorizedCount}</strong>{' '}
                  authorized document(s)
                  {data.authorizationSummary.restrictedCount > 0
                    ? ` (${data.authorizationSummary.restrictedCount} additional historical record(s) require explicit patient sharing consent).`
                    : data.authorizationSummary.hasAllRecordsConsent
                      ? ' (Patient granted full record consent).'
                      : ' scoped to your visits.'}
                </span>
              </div>
              {data.authorizationSummary.canUploadConsultationDocuments && (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setUploadFormOpen((v) => !v)}
                >
                  {uploadFormOpen ? 'Cancel Upload' : 'Upload Consultation Doc'}
                </Button>
              )}
            </div>

            {notice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{notice}</span>
              </div>
            )}

            {uploadFormOpen && (
              <form
                onSubmit={handleUpload}
                className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4"
              >
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-900">
                  Upload Consultation Document for {data.patient.fullName}
                </h4>
                {uploadError && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="doctor-doc-file"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Document (PDF, JPG, JPEG, PNG)
                    </label>
                    <input
                      id="doctor-doc-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleFileChange}
                      className="block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                      required
                    />
                  </div>
                  <Select
                    label="Category"
                    id="doctor-doc-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MedicalRecordCategory)}
                    options={DOCTOR_UPLOAD_CATEGORIES}
                  />
                  <Input
                    label="Document Title"
                    id="doctor-doc-title"
                    type="text"
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Cardiology Follow-up Summary"
                  />
                  {data.appointments.length > 0 && (
                    <Select
                      label="Link Appointment"
                      id="doctor-doc-apt"
                      value={appointmentId}
                      onChange={(e) => setAppointmentId(e.target.value)}
                      options={[
                        { label: 'General Consultation Relationship', value: '' },
                        ...data.appointments.map((a) => ({
                          label: `${new Date(a.appointmentDate).toLocaleDateString()} · ${a.timeLabel}`,
                          value: a.id,
                        })),
                      ]}
                    />
                  )}
                </div>

                <Textarea
                  label="Clinical Summary / Notes (Optional)"
                  id="doctor-doc-desc"
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                {isUploading && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-teal-600 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!selectedFile}
                    isLoading={isUploading}
                  >
                    Upload &amp; Share with Patient
                  </Button>
                </div>
              </form>
            )}

            {data.records.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" aria-hidden="true" />}
                title="No authorized medical documents"
                description="Documents linked to your consultations or explicitly shared by the patient will appear here."
              />
            ) : (
              <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                {data.records.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {rec.title}
                        </p>
                        <Badge variant="teal">
                          {RECORD_CATEGORY_META[rec.category]?.shortLabel ?? rec.category}
                        </Badge>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                          {rec.fileType}
                          {rec.fileSize > 0 ? ` · ${formatFileSize(rec.fileSize)}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Uploaded {new Date(rec.uploadedAt).toLocaleDateString()} &bull;{' '}
                        {rec.accessStatus}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setPreviewRecord(rec)}
                      >
                        Preview
                      </Button>
                      {rec.fileSize > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDownload(rec)}
                          aria-label={`Download ${rec.title}`}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <RecordPreviewModal
        record={previewRecord}
        downloadEndpoint={
          previewRecord
            ? `/api/doctor/records/${encodeURIComponent(previewRecord.id)}/download`
            : null
        }
        onClose={() => setPreviewRecord(null)}
      />
    </>
  );
}
