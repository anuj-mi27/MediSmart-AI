import { useRef, useState, type DragEvent } from 'react';
import { AlertCircle, FileSearch, FileText, Info, Loader2, UploadCloud, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function PatientReportExplainerPage() {
  useDocumentTitle('Report Explainer');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeKb: number;
    type: string;
  } | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!ALLOWED_TYPES.includes(file.type) && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Unsupported file format. Please select a PDF, PNG, or JPG diagnostic report.');
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setError('File exceeds the 10 MB size limit.');
      return;
    }

    setIsValidating(true);
    window.setTimeout(() => {
      setSelectedFile({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        type: file.type || 'application/pdf',
      });
      setIsValidating(false);
    }, 300);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Medical Report Explainer
              </h2>
              <Badge variant="teal">Phase 9 Integration</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Preview the report upload workflow. Automated medical report parsing and explanations
              will be integrated in Phase 9.
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Upload Area */}
        <Card padding="lg" className="lg:col-span-6">
          <h3 className="font-display text-base font-bold text-slate-900">Select Report File</h3>
          <p className="mt-1 text-xs text-slate-500">
            Supported formats: PDF, PNG, JPG · Maximum file size: 10 MB.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-teal-500 bg-teal-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-teal-200 bg-white text-teal-700">
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Drag and drop your PDF or report image
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Files are validated locally in the UI only and are not uploaded in Phase 3.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="sr-only"
              aria-label="Upload PDF or report image"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 bg-white"
            >
              Choose PDF / Report File
            </Button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {isValidating && (
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" aria-hidden="true" />
              <span>Validating selected file...</span>
            </div>
          )}

          {selectedFile && !isValidating && (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selectedFile.sizeKb} KB · {selectedFile.type}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                aria-label="Remove selected file"
                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </Card>

        {/* Explanation Preview Area */}
        <Card padding="lg" className="flex flex-col justify-between lg:col-span-6">
          <div>
            <div className="flex items-center gap-2">
              <FileSearch className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Explanation Preview
              </h3>
            </div>

            {selectedFile ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50/70 p-4 text-xs leading-relaxed text-teal-950">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">File Ready for Phase 9 Processing</p>
                    <p className="mt-1">
                      <strong>{selectedFile.name}</strong> was validated locally. Actual diagnostic
                      parsing, reference range mapping, and AI explanations will be integrated in{' '}
                      <strong>Phase 9</strong> once the secure document pipeline is active.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">What Phase 9 will display here:</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    <li>Plain-language summary of diagnostic sections</li>
                    <li>Key values compared against standard reference ranges</li>
                    <li>Suggested follow-up questions for your physician</li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
                <FileSearch className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-900">No report selected</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Choose a PDF or image report on the left to preview how the explainer workspace
                  prepares documents for Phase 9 analysis.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
