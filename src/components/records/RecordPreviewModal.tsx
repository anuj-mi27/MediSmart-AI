import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Download,
  FileText,
  Pencil,
  Shield,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  fetchAuthorizedRecordBlob,
  formatFileSize,
  RECORD_CATEGORY_META,
  type MedicalRecordItem,
} from '../../services/recordsApi';
import type { PatientMedicalRecord } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ErrorState, LoadingSkeleton } from '../ui/StateFeedback';

interface RecordPreviewModalProps {
  record: MedicalRecordItem | PatientMedicalRecord | null;
  downloadEndpoint: string | null;
  onClose: () => void;
  onEdit?: (record: MedicalRecordItem) => void;
  onDelete?: (record: MedicalRecordItem) => void;
}

function isFullRecord(
  r: MedicalRecordItem | PatientMedicalRecord
): r is MedicalRecordItem {
  return 'originalFilename' in r;
}

export function RecordPreviewModal({
  record,
  downloadEndpoint,
  onClose,
  onEdit,
  onDelete,
}: RecordPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const loadPreview = useCallback(async () => {
    if (!record || !downloadEndpoint) return;
    setIsLoadingPreview(true);
    setPreviewError(null);
    try {
      const { blob } = await fetchAuthorizedRecordBlob(downloadEndpoint, 'inline');
      const nextUrl = URL.createObjectURL(blob);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Unable to load authorized document preview.'
      );
    } finally {
      setIsLoadingPreview(false);
    }
  }, [record, downloadEndpoint]);

  useEffect(() => {
    if (!record || !downloadEndpoint) {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewError(null);
      return;
    }

    const full = isFullRecord(record);
    const hasStoredFile = full ? record.fileSize > 0 : false;
    if (hasStoredFile) {
      void loadPreview();
    } else {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewError(null);
    }

    return () => {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [record, downloadEndpoint, loadPreview]);

  const handleDownload = async () => {
    if (!record || !downloadEndpoint) return;
    setIsDownloading(true);
    try {
      const { blob, filename } = await fetchAuthorizedRecordBlob(
        downloadEndpoint,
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
      setPreviewError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (!record) return null;

  const full = isFullRecord(record);
  const categoryMeta = RECORD_CATEGORY_META[record.category] ?? RECORD_CATEGORY_META.GENERAL;
  const isPdf =
    record.fileType === 'PDF' || (full && record.mimeType === 'application/pdf');
  const isImage =
    record.fileType === 'JPEG' ||
    record.fileType === 'PNG' ||
    (full && (record.mimeType === 'image/jpeg' || record.mimeType === 'image/png'));

  return (
    <Modal
      isOpen={Boolean(record)}
      onClose={onClose}
      title={record.title}
      subtitle={`${categoryMeta.label} • Uploaded ${new Date(record.uploadedAt).toLocaleDateString()}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Metadata Strip */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p>
              <strong className="text-slate-900">Category:</strong> {categoryMeta.label}
            </p>
            <p>
              <strong className="text-slate-900">File:</strong>{' '}
              {full ? record.originalFilename : record.fileType}{' '}
              <span className="font-mono text-[11px] text-slate-500">
                ({record.fileType}
                {full ? `, ${formatFileSize(record.fileSize)}` : ''})
              </span>
            </p>
            {full && (
              <p className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900">Access:</strong> {record.accessStatus}
                </span>
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            {full && record.doctorName && (
              <p className="flex items-center gap-1.5">
                <Stethoscope className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900">Doctor:</strong> {record.doctorName}
                  {record.doctorSpecialization
                    ? ` (${record.doctorSpecialization})`
                    : ''}
                </span>
              </p>
            )}
            {full && record.appointmentDate && (
              <p className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                <span>
                  <strong className="text-slate-900">Visit:</strong>{' '}
                  {new Date(record.appointmentDate).toLocaleDateString()}{' '}
                  {record.appointmentTimeLabel ? `(${record.appointmentTimeLabel})` : ''}
                </span>
              </p>
            )}
            <p>
              <strong className="text-slate-900">Notes:</strong>{' '}
              {(full ? record.description : record.summary) || 'No description provided.'}
            </p>
          </div>
        </div>

        {/* Preview Viewport */}
        {full && record.fileSize > 0 && downloadEndpoint ? (
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            {isLoadingPreview ? (
              <LoadingSkeleton rows={4} />
            ) : previewError ? (
              <ErrorState
                title="Preview unavailable"
                message={previewError}
                onRetry={loadPreview}
              />
            ) : blobUrl && isPdf ? (
              <iframe
                src={blobUrl}
                title={`Preview of ${record.title}`}
                className="h-[440px] w-full rounded-lg border border-slate-100 bg-slate-50"
              />
            ) : blobUrl && isImage ? (
              <div className="flex max-h-[440px] items-center justify-center overflow-hidden rounded-lg bg-slate-50 p-2">
                <img
                  src={blobUrl}
                  alt={record.title}
                  className="max-h-[420px] w-auto rounded object-contain"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-slate-600">
                <FileText className="mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
                <p>Inline preview is not supported for this file format.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Use the secure download button below to view this document locally.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <span>Metadata record without an attached binary file.</span>
            <Badge variant="neutral">{record.fileType}</Badge>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {full && onEdit && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => onEdit(record)}
              >
                Edit Metadata
              </Button>
            )}
            {full && onDelete && record.canPatientDelete && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50"
                onClick={() => onDelete(record)}
              >
                Delete
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {full && record.fileSize > 0 && downloadEndpoint && (
              <Button
                variant="primary"
                size="sm"
                isLoading={isDownloading}
                leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handleDownload()}
              >
                Secure Download
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
