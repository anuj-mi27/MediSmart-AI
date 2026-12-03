import { useEffect, useState } from 'react';
import { AlertCircle, Download, Eye, FileSearch, Languages } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { reportAnalyzerApi, type MedicalReportDto } from '../../services/reportAnalyzerApi';

export function DoctorReportsPage() {
  useDocumentTitle('Shared Patient Reports');

  const [reports, setReports] = useState<MedicalReportDto[]>([]);
  const [selected, setSelected] = useState<MedicalReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');

  useEffect(() => {
    reportAnalyzerApi
      .listDoctorSharedReports()
      .then((res) => {
        setReports(res.reports);
        setSelected(res.reports[0] ?? null);
      })
      .catch((err) => {
        setError(
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to load patient-shared reports.'
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const handleOpenOriginal = async (disposition: 'inline' | 'attachment') => {
    if (!selected) return;
    try {
      const blob = await reportAnalyzerApi.fetchReportBlob({
        reportId: selected.id,
        disposition,
        asDoctor: true,
      });
      const url = URL.createObjectURL(blob);
      if (disposition === 'inline') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = selected.originalFilename;
        a.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Unable to retrieve shared report file.'
      );
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading patient-shared lab reports..." />;
  }

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Patient-Shared Diagnostic Reports
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Only reports explicitly shared by patients with your clinician profile appear here.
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
      </Card>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {reports.length === 0 ? (
        <Card padding="lg" className="text-center">
          <FileSearch className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No shared diagnostic reports yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            When a patient grants permission to a report, its extracted values and AI summary will
            appear here.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="lg:col-span-4 space-y-2.5">
            <h3 className="font-display text-base font-bold text-slate-900">
              Shared Reports ({reports.length})
            </h3>
            {reports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelected(rep)}
                className={`w-full rounded-lg border p-3 text-left cursor-pointer ${
                  selected?.id === rep.id
                    ? 'border-teal-500 bg-teal-50/50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 truncate">{rep.title}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {rep.patientName} {rep.patientCode ? `(${rep.patientCode})` : ''}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {rep.reportType} · {rep.results.length} parameter(s)
                </p>
              </button>
            ))}
          </Card>

          <Card padding="lg" className="lg:col-span-8 space-y-4">
            {selected && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selected.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Patient: {selected.patientName}{' '}
                      {selected.patientCode ? `(${selected.patientCode})` : ''} ·{' '}
                      {selected.originalFilename}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => handleOpenOriginal('inline')}
                    >
                      View Original
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      onClick={() => handleOpenOriginal('attachment')}
                    >
                      Download
                    </Button>
                  </div>
                </div>

                {selected.analysis && (
                  <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                      <Languages className="h-4 w-4" aria-hidden="true" />
                      <span>AI Patient Summary</span>
                    </div>
                    <p className="text-sm text-slate-800">
                      {language === 'hi'
                        ? selected.analysis.overallSummaryHindi
                        : selected.analysis.overallSummaryEnglish}
                    </p>
                  </div>
                )}

                <div className="space-y-2.5">
                  {selected.results.map((r) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{r.testName}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {r.measuredValue} {r.unit}
                          </span>
                          <Badge
                            variant={
                              r.status === 'NORMAL'
                                ? 'emerald'
                                : r.status === 'HIGH' || r.status === 'LOW' || r.status === 'BORDERLINE'
                                  ? 'amber'
                                  : 'neutral'
                            }
                          >
                            {r.status}
                          </Badge>
                        </div>
                      </div>
                      {r.referenceRange && (
                        <p className="mt-1 text-xs text-slate-500">
                          Lab Reference Range: {r.referenceRange}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs text-slate-700">
                        {language === 'hi' ? r.hindiExplanation : r.englishExplanation}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
