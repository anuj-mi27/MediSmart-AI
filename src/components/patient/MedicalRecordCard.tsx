import {
  Activity,
  Calendar,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FlaskConical,
  Pencil,
  Pill,
  ScanLine,
  Shield,
  Stethoscope,
  Syringe,
  Trash2,
} from 'lucide-react';
import type { MedicalRecordCategory, PatientMedicalRecord } from '../../services/patientApi';
import {
  formatFileSize,
  RECORD_CATEGORY_META,
  type MedicalRecordItem,
} from '../../services/recordsApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

type RecordCardInput = MedicalRecordItem | PatientMedicalRecord;

interface MedicalRecordCardProps {
  record: RecordCardInput;
  onView: (record: RecordCardInput) => void;
  onDownload?: (record: MedicalRecordItem) => void;
  onEdit?: (record: MedicalRecordItem) => void;
  onDelete?: (record: MedicalRecordItem) => void;
}

const CATEGORY_STYLE: Record<
  MedicalRecordCategory,
  { variant: 'teal' | 'navy' | 'emerald' | 'amber' | 'neutral'; icon: typeof FileText }
> = {
  LABORATORY: { variant: 'teal', icon: FlaskConical },
  PRESCRIPTION: { variant: 'emerald', icon: Pill },
  IMAGING: { variant: 'navy', icon: ScanLine },
  CONSULTATION: { variant: 'teal', icon: Stethoscope },
  VACCINATION: { variant: 'amber', icon: Syringe },
  DISCHARGE_SUMMARY: { variant: 'navy', icon: Activity },
  GENERAL: { variant: 'neutral', icon: FileCheck2 },
};

function isRichRecord(r: RecordCardInput): r is MedicalRecordItem {
  return 'originalFilename' in r;
}

export function MedicalRecordCard({
  record,
  onView,
  onDownload,
  onEdit,
  onDelete,
}: MedicalRecordCardProps) {
  const style = CATEGORY_STYLE[record.category] ?? CATEGORY_STYLE.GENERAL;
  const label = RECORD_CATEGORY_META[record.category]?.shortLabel ?? record.category;
  const Icon = style.icon;
  const rich = isRichRecord(record);

  const formattedDate = new Date(record.uploadedAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Card
      hoverable
      padding="md"
      className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-teal-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
              {record.title}
            </h3>
            <Badge variant={style.variant}>{label}</Badge>
            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
              {record.fileType}
              {rich && record.fileSize > 0 ? ` · ${formatFileSize(record.fileSize)}` : ''}
            </span>
          </div>

          {(rich ? record.description : record.summary) && (
            <p className="line-clamp-2 text-xs text-slate-600">
              {rich ? record.description : record.summary}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Uploaded {formattedDate}
            </span>
            {rich && record.doctorName && (
              <span className="inline-flex items-center gap-1">
                <Stethoscope className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {record.doctorName}
              </span>
            )}
            {rich && record.appointmentDate && (
              <span>
                Visit {new Date(record.appointmentDate).toLocaleDateString()}
              </span>
            )}
            {rich && (
              <span className="inline-flex items-center gap-1 text-teal-700">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                {record.accessStatus}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => onView(record)}
        >
          View
        </Button>
        {rich && onDownload && record.fileSize > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDownload(record)}
            aria-label={`Download ${record.title}`}
            title="Secure Download"
          >
            <Download className="h-4 w-4" />
          </Button>
        )}
        {rich && onEdit && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(record)}
            aria-label={`Edit metadata for ${record.title}`}
            title="Edit Metadata"
          >
            <Pencil className="h-4 w-4" />
          </Button>
        )}
        {rich && onDelete && record.canPatientDelete && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(record)}
            className="text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            aria-label={`Delete ${record.title}`}
            title="Delete Record"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </Card>
  );
}
