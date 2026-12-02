import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  UploadCloud,
} from 'lucide-react';
import type { MedicalRecordCategory } from '../../services/patientApi';
import {
  formatFileSize,
  RECORD_CATEGORY_META,
  recordsApi,
  type AssociatedAppointmentOption,
  type AssociatedDoctorOption,
  type MedicalRecordItem,
} from '../../services/recordsApi';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';

interface RecordUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: (record: MedicalRecordItem, message: string) => void;
  associatedDoctors: AssociatedDoctorOption[];
  associatedAppointments: AssociatedAppointmentOption[];
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_REGEX = /\.(pdf|jpg|jpeg|png)$/i;

const CATEGORY_OPTIONS = (Object.keys(RECORD_CATEGORY_META) as MedicalRecordCategory[]).map(
  (value) => ({
    label: RECORD_CATEGORY_META[value].label,
    value,
  })
);

export function RecordUploadModal({
  isOpen,
  onClose,
  onUploaded,
  associatedDoctors,
  associatedAppointments,
}: RecordUploadModalProps) {
  const [step, setStep] = useState<'FORM' | 'REVIEW'>('FORM');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<MedicalRecordCategory>('LABORATORY');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const resetForm = () => {
    setStep('FORM');
    setSelectedFile(null);
    setCategory('LABORATORY');
    setTitle('');
    setDescription('');
    setDoctorId('');
    setAppointmentId('');
    setValidationError(null);
    setIsUploading(false);
    setUploadProgress(0);
  };

  const handleClose = () => {
    if (isUploading) return;
    resetForm();
    onClose();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_EXT_REGEX.test(file.name)) {
      setValidationError(
        'Unsupported file format. Please choose a PDF, JPG, JPEG, or PNG document.'
      );
      setSelectedFile(null);
      return;
    }

    if (file.size <= 0) {
      setValidationError('Selected file appears empty.');
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_BYTES) {
      setValidationError('File exceeds the 10 MB security limit.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleContinueToReview = (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!selectedFile) {
      setValidationError('Please select a PDF, JPG, JPEG, or PNG document first.');
      return;
    }
    setStep('REVIEW');
  };

  const handleConfirmUpload = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    setUploadProgress(5);
    setValidationError(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('category', category);
    if (title.trim()) formData.append('title', title.trim());
    if (description.trim()) formData.append('description', description.trim());
    if (doctorId) formData.append('doctorId', doctorId);
    if (appointmentId) formData.append('appointmentId', appointmentId);

    try {
      const res = await recordsApi.uploadPatientRecord(formData, (pct) => {
        setUploadProgress(pct);
      });
      resetForm();
      onUploaded(res.record, res.message);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to upload medical document.'
      );
      setStep('FORM');
      setUploadProgress(0);
    } finally {
      setIsUploading(false);
    }
  };

  const linkedDoctorObj = associatedDoctors.find((d) => d.doctorId === doctorId);
  const linkedAppointmentObj = associatedAppointments.find((a) => a.id === appointmentId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Upload Medical Document"
      subtitle={
        step === 'FORM'
          ? 'Step 1 of 2 • Select document and clinical metadata'
          : 'Step 2 of 2 • Review upload details before storing'
      }
      maxWidthClass="max-w-xl"
    >
      {validationError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{validationError}</span>
        </div>
      )}

      {step === 'REVIEW' && selectedFile ? (
        <div className="space-y-4">
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Selected File</span>
              <span className="font-semibold text-slate-900">
                {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Document Category</span>
              <span className="font-semibold text-teal-800">
                {RECORD_CATEGORY_META[category].label}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Document Title</span>
              <span className="font-semibold text-slate-900">
                {title.trim() || selectedFile.name}
              </span>
            </div>
            {description.trim() && (
              <div className="border-t border-slate-200 pt-2">
                <span className="block text-slate-500">Description</span>
                <p className="mt-0.5 text-slate-800">{description.trim()}</p>
              </div>
            )}
            {linkedDoctorObj && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Associated Doctor</span>
                <span className="font-medium text-slate-900">
                  {linkedDoctorObj.fullName} ({linkedDoctorObj.specialization})
                </span>
              </div>
            )}
            {linkedAppointmentObj && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Associated Appointment</span>
                <span className="font-medium text-slate-900">
                  {linkedAppointmentObj.doctorName} ·{' '}
                  {new Date(linkedAppointmentObj.appointmentDate).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>

          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Validating signature &amp; storing securely...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-teal-600 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
            <span>
              Your document is validated on the server by content signature and stored privately
              outside public paths.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={isUploading}
              onClick={() => setStep('FORM')}
            >
              Back
            </Button>
            <Button
              type="button"
              isLoading={isUploading}
              leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void handleConfirmUpload()}
            >
              Confirm &amp; Store Document
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleContinueToReview} className="space-y-4">
          <div>
            <label
              htmlFor="record-file-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Document File (PDF, JPG, JPEG, PNG — Max 10 MB)
            </label>
            <label
              htmlFor="record-file-input"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-teal-500 hover:bg-teal-50/30"
            >
              <UploadCloud className="h-7 w-7 text-teal-600" aria-hidden="true" />
              <span className="mt-2 text-sm font-semibold text-slate-800">
                {selectedFile ? selectedFile.name : 'Click to choose a medical document'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                {selectedFile
                  ? `${formatFileSize(selectedFile.size)} ready for upload`
                  : 'Accepted formats: PDF, JPG, JPEG, PNG'}
              </span>
              <input
                id="record-file-input"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Document Category"
              id="upload-record-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MedicalRecordCategory)}
              options={CATEGORY_OPTIONS}
            />
            <Input
              label="Document Title (Optional)"
              id="upload-record-title"
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Lipid Panel Lab Report"
            />
          </div>

          <Textarea
            label="Description / Clinical Context (Optional)"
            id="upload-record-description"
            rows={2}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional summary, lab date, or notes for your physician..."
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Associated Doctor (Optional)"
              id="upload-record-doctor"
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                if (
                  appointmentId &&
                  e.target.value &&
                  associatedAppointments.find((a) => a.id === appointmentId)?.doctorId !==
                    e.target.value
                ) {
                  setAppointmentId('');
                }
              }}
              options={[
                { label: 'Not linked to a specific doctor', value: '' },
                ...associatedDoctors.map((doc) => ({
                  label: `${doc.fullName} (${doc.specialization})`,
                  value: doc.doctorId,
                })),
              ]}
            />
            <Select
              label="Associated Appointment (Optional)"
              id="upload-record-appointment"
              value={appointmentId}
              onChange={(e) => {
                const nextAptId = e.target.value;
                setAppointmentId(nextAptId);
                const apt = associatedAppointments.find((a) => a.id === nextAptId);
                if (apt?.doctorId) {
                  setDoctorId(apt.doctorId);
                }
              }}
              options={[
                { label: 'Not linked to an appointment', value: '' },
                ...associatedAppointments.map((apt) => ({
                  label: `${apt.doctorName} · ${new Date(
                    apt.appointmentDate
                  ).toLocaleDateString()}`,
                  value: apt.id,
                })),
              ]}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!selectedFile}
              leftIcon={<FileText className="h-4 w-4" aria-hidden="true" />}
            >
              Review Upload
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
