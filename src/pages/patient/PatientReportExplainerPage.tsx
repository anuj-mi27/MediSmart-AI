import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSearch,
  FileText,
  Info,
  Languages,
  Plus,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { bookingApi, type PublicVerifiedDoctorSummary } from '../../services/bookingApi';
import {
  REPORT_CATEGORY_OPTIONS,
  reportAnalyzerApi,
  type MedicalReportDto,
  type PatientReportsListResponse,
  type ReportCategory,
  type ReportResultStatus,
} from '../../services/reportAnalyzerApi';

const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function statusBadgeVariant(status: ReportResultStatus): 'emerald' | 'amber' | 'neutral' {
  switch (status) {
    case 'NORMAL':
      return 'emerald';
    case 'HIGH':
    case 'LOW':
    case 'BORDERLINE':
      return 'amber';
    default:
      return 'neutral';
  }
}

function processingBadge(status: MedicalReportDto['processingStatus']) {
  switch (status) {
    case 'COMPLETED':
      return <Badge variant="emerald">Analyzed</Badge>;
    case 'NEEDS_CONFIRMATION':
      return <Badge variant="amber">Needs Confirmation</Badge>;
    case 'FAILED':
      return <Badge variant="amber">Failed</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export function PatientReportExplainerPage() {
  useDocumentTitle('AI Medical Report Analyzer');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [data, setData] = useState<PatientReportsListResponse | null>(null);
  const [selectedReport, setSelectedReport] = useState<MedicalReportDto | null>(null);
  const [doctors, setDoctors] = useState<PublicVerifiedDoctorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');

  // Upload state
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState<ReportCategory>('CBC');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Manual confirmation editor
  const [confirmRows, setConfirmRows] = useState<
    Array<{ testName: string; measuredValue: string; unit: string; referenceRange: string }>
  >([{ testName: '', measuredValue: '', unit: '', referenceRange: '' }]);
  const [confirming, setConfirming] = useState(false);

  // Sharing state
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [sharing, setSharing] = useState(false);

  const loadReports = useCallback(async (selectId?: string) => {
    try {
      const res = await reportAnalyzerApi.listPatientReports();
      setData(res);
      const target =
        (selectId ? res.reports.find((r) => r.id === selectId) : null) ??
        res.reports[0] ??
        null;
      setSelectedReport(target);
      if (target?.results.length) {
        setConfirmRows(
          target.results.map((r) => ({
            testName: r.testName,
            measuredValue: r.measuredValue,
            unit: r.unit,
            referenceRange: r.referenceRange,
          }))
        );
      } else {
        setConfirmRows([{ testName: '', measuredValue: '', unit: '', referenceRange: '' }]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
    bookingApi
      .listDoctors({ limit: 50 })
      .then((res) => setDoctors(res.doctors))
      .catch(() => undefined);
  }, [loadReports]);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const lower = file.name.toLowerCase();
    const validExt =
      lower.endsWith('.pdf') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');

    if (!ALLOWED_TYPES.includes(file.type) && !validExt) {
      setUploadError('Unsupported file format. Please select a PDF, PNG, or JPG report.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setUploadError('File exceeds the 10 MB size limit.');
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilePick(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('Please select a PDF, JPG, or PNG file first.');
      return;
    }
    if (title.trim().length < 2) {
      setUploadError('Please enter a report title (at least 2 characters).');
      return;
    }
    setUploading(true);
    setUploadError(null);
    setActionMessage(null);
    try {
      const res = await reportAnalyzerApi.uploadReport({
        file: selectedFile,
        title: title.trim(),
        reportType,
      });
      setSelectedFile(null);
      setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setActionMessage(res.message);
      await loadReports(res.report.id);
    } catch (err) {
      setUploadError(
        err instanceof ApiRequestError
          ? err.message
          : 'Unable to upload and analyze the report. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmManual = async () => {
    if (!selectedReport) return;
    const validRows = confirmRows.filter((r) => r.testName.trim() && r.measuredValue.trim());
    if (validRows.length === 0) {
      setUploadError('Please enter at least one test name and measured value.');
      return;
    }
    setConfirming(true);
    setUploadError(null);
    try {
      const res = await reportAnalyzerApi.confirmReportResults(selectedReport.id, validRows);
      setActionMessage(res.message);
      await loadReports(selectedReport.id);
    } catch (err) {
      setUploadError(err instanceof ApiRequestError ? err.message : 'Unable to confirm results.');
    } finally {
      setConfirming(false);
    }
  };

  const handleViewOrDownload = async (disposition: 'inline' | 'attachment') => {
    if (!selectedReport) return;
    try {
      const blob = await reportAnalyzerApi.fetchReportBlob({
        reportId: selectedReport.id,
        disposition,
      });
      const url = URL.createObjectURL(blob);
      if (disposition === 'inline') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = selectedReport.originalFilename;
        a.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setUploadError(
        err instanceof ApiRequestError ? err.message : 'Unable to retrieve original report.'
      );
    }
  };

  const handleShareWithDoctor = async () => {
    if (!selectedReport || !selectedDoctorId) return;
    setSharing(true);
    setUploadError(null);
    try {
      const res = await reportAnalyzerApi.grantDoctorPermission(
        selectedReport.id,
        selectedDoctorId
      );
      setActionMessage(res.message);
      setSelectedDoctorId('');
      await loadReports(selectedReport.id);
    } catch (err) {
      setUploadError(
        err instanceof ApiRequestError ? err.message : 'Unable to share report with doctor.'
      );
    } finally {
      setSharing(false);
    }
  };

  const handleRevokeDoctor = async (doctorId: string) => {
    if (!selectedReport) return;
    try {
      const res = await reportAnalyzerApi.revokeDoctorPermission(selectedReport.id, doctorId);
      setActionMessage(res.message);
      await loadReports(selectedReport.id);
    } catch (err) {
      setUploadError(err instanceof ApiRequestError ? err.message : 'Unable to revoke access.');
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      const res = await reportAnalyzerApi.deleteReport(reportId);
      setActionMessage(res.message);
      await loadReports();
    } catch (err) {
      setUploadError(err instanceof ApiRequestError ? err.message : 'Unable to delete report.');
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading Medical Report Analyzer..." />;
  }

  const summary = data?.summary;
  const reports = data?.reports ?? [];

  return (
    <div className="space-y-6">
      {/* Header & Summary Stats */}
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                AI Medical Report Analyzer
              </h2>
              <Badge variant="teal">English &amp; हिंदी</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Upload laboratory reports (PDF, JPG, PNG) to extract test values, compare printed
              reference ranges, and read clear educational explanations.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                language === 'en' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                language === 'hi' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              हिंदी (Hindi)
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs font-medium text-slate-500">Total Reports</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900">
              {summary?.totalReports ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-xs font-medium text-emerald-700">Normal Markers</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-800">
              {summary?.normalCount ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3.5">
            <p className="text-xs font-medium text-rose-700">High Markers</p>
            <p className="mt-1 font-display text-2xl font-bold text-rose-800">
              {summary?.highCount ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5">
            <p className="text-xs font-medium text-amber-800">Low Markers</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-900">
              {summary?.lowCount ?? 0}
            </p>
          </div>
        </div>
      </Card>

      {uploadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      {actionMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Upload & History */}
        <div className="space-y-6 lg:col-span-5">
          <Card padding="lg">
            <h3 className="font-display text-base font-bold text-slate-900">Upload New Report</h3>
            <p className="mt-1 text-xs text-slate-500">
              PDF, JPG, or PNG · Max 10 MB · Stored privately
            </p>

            <div className="mt-4 space-y-3">
              <Input
                id="report-title"
                label="Report Title"
                placeholder="e.g., CBC Panel - Dec 2026"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={uploading}
              />
              <Select
                id="report-category"
                label="Report Panel"
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportCategory)}
                options={REPORT_CATEGORY_OPTIONS}
                disabled={uploading}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? 'border-teal-500 bg-teal-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                }`}
              >
                <UploadCloud className="h-6 w-6 text-teal-700" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-slate-700">
                  Drag &amp; drop report file here
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  onChange={(e) => handleFilePick(e.target.files?.[0])}
                  className="sr-only"
                  aria-label="Choose medical report file"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  Browse File
                </Button>
              </div>

              {selectedFile && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/50 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                    <span className="truncate font-medium text-slate-900">{selectedFile.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    aria-label="Remove selected file"
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                fullWidth
                isLoading={uploading}
                onClick={handleUpload}
              >
                {uploading ? 'Extracting & Analyzing...' : 'Upload & Analyze Report'}
              </Button>
            </div>
          </Card>

          <Card padding="lg">
            <h3 className="font-display text-base font-bold text-slate-900">
              Report History ({reports.length})
            </h3>
            {reports.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No reports analyzed yet. Upload your first lab report above.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {reports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      setSelectedReport(rep);
                      setConfirmRows(
                        rep.results.length > 0
                          ? rep.results.map((r) => ({
                              testName: r.testName,
                              measuredValue: r.measuredValue,
                              unit: r.unit,
                              referenceRange: r.referenceRange,
                            }))
                          : [{ testName: '', measuredValue: '', unit: '', referenceRange: '' }]
                      );
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      selectedReport?.id === rep.id
                        ? 'border-teal-500 bg-teal-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">{rep.title}</p>
                      {processingBadge(rep.processingStatus)}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {rep.reportType} · {new Date(rep.createdAt).toLocaleDateString()} ·{' '}
                      {rep.results.length} parameter(s)
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Full Analysis */}
        <div className="space-y-6 lg:col-span-7">
          {!selectedReport ? (
            <Card padding="lg" className="text-center">
              <FileSearch className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Select or upload a report to view full AI analysis
              </p>
            </Card>
          ) : (
            <Card padding="lg" className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selectedReport.title}
                    </h3>
                    {processingBadge(selectedReport.processingStatus)}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedReport.originalFilename} · Confidence:{' '}
                    {selectedReport.extractionConfidence} · Method: {selectedReport.extractionMethod}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => handleViewOrDownload('inline')}
                  >
                    View
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => handleViewOrDownload('attachment')}
                  >
                    Download
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                    onClick={() => handleDeleteReport(selectedReport.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>

              {/* Overall Bilingual Summary */}
              {selectedReport.analysis && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-800">
                    <Languages className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {language === 'hi' ? 'सारांश (Simple Hindi)' : 'Summary (Simple English)'}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800">
                    {language === 'hi'
                      ? selectedReport.analysis.overallSummaryHindi
                      : selectedReport.analysis.overallSummaryEnglish}
                  </p>
                </div>
              )}

              {/* Manual Confirmation Form if low confidence or user wants to confirm */}
              {(selectedReport.needsManualConfirmation ||
                selectedReport.processingStatus === 'FAILED') && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex items-start gap-2 text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="text-xs">
                      <p className="font-semibold">Manual Confirmation Requested</p>
                      <p className="mt-0.5">
                        Extraction confidence was low. Please confirm or enter the exact values
                        printed on your report instead of guessing.
                      </p>
                    </div>
                  </div>
                  {confirmRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <Input
                        id={`confirm-test-${idx}`}
                        label="Test Name"
                        placeholder="e.g. Hemoglobin"
                        value={row.testName}
                        onChange={(e) =>
                          setConfirmRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, testName: e.target.value } : r))
                          )
                        }
                      />
                      <Input
                        id={`confirm-val-${idx}`}
                        label="Value"
                        placeholder="e.g. 11.2"
                        value={row.measuredValue}
                        onChange={(e) =>
                          setConfirmRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, measuredValue: e.target.value } : r
                            )
                          )
                        }
                      />
                      <Input
                        id={`confirm-unit-${idx}`}
                        label="Unit"
                        placeholder="e.g. g/dL"
                        value={row.unit}
                        onChange={(e) =>
                          setConfirmRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                          )
                        }
                      />
                      <Input
                        id={`confirm-ref-${idx}`}
                        label="Reference Range"
                        placeholder="12.0 - 15.5"
                        value={row.referenceRange}
                        onChange={(e) =>
                          setConfirmRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, referenceRange: e.target.value } : r
                            )
                          )
                        }
                      />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() =>
                        setConfirmRows((prev) => [
                          ...prev,
                          { testName: '', measuredValue: '', unit: '', referenceRange: '' },
                        ])
                      }
                    >
                      Add Test Row
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={confirming}
                      onClick={handleConfirmManual}
                    >
                      Confirm &amp; Analyze Values
                    </Button>
                  </div>
                </div>
              )}

              {/* Extracted Parameters */}
              {selectedReport.results.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">
                    Extracted Parameters ({selectedReport.results.length})
                  </h4>
                  {selectedReport.results.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-white p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{item.testName}</p>
                          <p className="text-xs text-slate-500">{item.whatItMeasures}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {item.measuredValue} {item.unit}
                          </span>
                          <Badge variant={statusBadgeVariant(item.status)}>{item.status}</Badge>
                        </div>
                      </div>
                      {item.referenceRange && (
                        <p className="text-xs text-slate-500">
                          Printed Lab Reference Range: <strong>{item.referenceRange}</strong>
                        </p>
                      )}
                      <p className="text-xs leading-relaxed text-slate-700">
                        {language === 'hi' ? item.hindiExplanation : item.englishExplanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Questions for Doctor */}
              {selectedReport.analysis && selectedReport.analysis.questionsForDoctor.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Questions You May Ask Your Doctor
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
                    {selectedReport.analysis.questionsForDoctor.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Doctor Sharing */}
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Share2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <span>Share Report with Verified Doctor</span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="flex-1">
                    <Select
                      id="share-doctor"
                      label="Verified Doctor"
                      value={selectedDoctorId}
                      onChange={(e) => setSelectedDoctorId(e.target.value)}
                      options={[
                        { label: 'Select a verified doctor...', value: '' },
                        ...doctors.map((d) => ({
                          label: `${d.fullName} (${d.specialization})`,
                          value: d.doctorId,
                        })),
                      ]}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="navy"
                    size="md"
                    disabled={!selectedDoctorId}
                    isLoading={sharing}
                    onClick={handleShareWithDoctor}
                  >
                    Grant Access
                  </Button>
                </div>
                {selectedReport.permissions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {selectedReport.permissions.map((perm) => (
                      <div
                        key={perm.id}
                        className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong>{perm.doctorName}</strong> ({perm.specialization})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRevokeDoctor(perm.doctorId)}
                          className="font-medium text-rose-600 hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Mandatory Disclaimer */}
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>{selectedReport.analysis?.disclaimer}</span>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
