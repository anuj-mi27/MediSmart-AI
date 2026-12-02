import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  ShieldOff,
  UserPlus,
} from 'lucide-react';
import {
  recordsApi,
  type MedicalRecordItem,
  type RecordPermissionItem,
} from '../../services/recordsApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select } from '../ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../ui/StateFeedback';

interface RecordPermissionsPanelProps {
  records: MedicalRecordItem[];
  onPermissionsChanged: () => void;
}

export function RecordPermissionsPanel({
  records,
  onPermissionsChanged,
}: RecordPermissionsPanelProps) {
  const [permissions, setPermissions] = useState<RecordPermissionItem[]>([]);
  const [eligibleDoctors, setEligibleDoctors] = useState<
    Array<{
      doctorId: string;
      fullName: string;
      specialization: string;
      clinicName: string | null;
    }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [doctorId, setDoctorId] = useState('');
  const [recordId, setRecordId] = useState('');
  const [scope, setScope] = useState<'READ' | 'READ_AND_UPLOAD'>('READ');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPermissions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await recordsApi.listPatientPermissions();
      setPermissions(res.permissions);
      setEligibleDoctors(res.eligibleDoctors);
      setDoctorId((prev) => prev || res.eligibleDoctors[0]?.doctorId || '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load sharing permissions.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const handleGrant = async (e: FormEvent) => {
    e.preventDefault();
    if (!doctorId) return;
    setIsSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await recordsApi.grantPatientPermission({
        doctorId,
        recordId: recordId || null,
        scope,
        notes: notes.trim() || null,
      });
      setNotice(res.message);
      setNotes('');
      await loadPermissions();
      onPermissionsChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to grant access permission.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (permId: string) => {
    setBusyId(permId);
    setError(null);
    setNotice(null);
    try {
      const res = await recordsApi.revokePatientPermission(permId);
      setNotice(res.message);
      await loadPermissions();
      onPermissionsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke permission.');
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) return <LoadingSkeleton rows={3} />;

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Grant Verified Doctor Access
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Explicitly share all records or a specific document with a credential-verified
              doctor. Appointment relationships alone do not unlock unlinked historical documents.
            </p>
          </div>
          <Badge variant="teal">Patient Consent</Badge>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {eligibleDoctors.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No verified active doctors are currently available for record sharing.
          </p>
        ) : (
          <form onSubmit={handleGrant} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Verified Clinician"
              id="perm-doctor-select"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              options={eligibleDoctors.map((doc) => ({
                label: `${doc.fullName} (${doc.specialization})`,
                value: doc.doctorId,
              }))}
            />
            <Select
              label="Document Scope"
              id="perm-record-select"
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
              options={[
                { label: 'All My Medical Records', value: '' },
                ...records.map((r) => ({ label: r.title, value: r.id })),
              ]}
            />
            <Select
              label="Permission Level"
              id="perm-scope-select"
              value={scope}
              onChange={(e) => setScope(e.target.value as 'READ' | 'READ_AND_UPLOAD')}
              options={[
                { label: 'View & Download (Read-Only)', value: 'READ' },
                { label: 'View, Download & Upload Docs', value: 'READ_AND_UPLOAD' },
              ]}
            />
            <Input
              label="Consent Note (Optional)"
              id="perm-notes-input"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Pre-visit cardiology review"
            />
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <Button
                type="submit"
                size="sm"
                isLoading={isSubmitting}
                leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Grant Record Access
              </Button>
            </div>
          </form>
        )}
      </Card>

      {error && permissions.length === 0 ? (
        <ErrorState
          title="Could not load permissions"
          message={error}
          onRetry={loadPermissions}
        />
      ) : permissions.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" aria-hidden="true" />}
          title="No clinician sharing grants yet"
          description="Your uploaded records remain strictly private unless linked to a visit or explicitly shared above."
        />
      ) : (
        <div className="space-y-3">
          {permissions.map((perm) => (
            <Card
              key={perm.id}
              padding="md"
              className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {perm.doctorName}
                  </h4>
                  <Badge variant={perm.isActive ? 'emerald' : 'neutral'}>
                    {perm.isActive ? 'Active Access' : 'Revoked'}
                  </Badge>
                  <Badge variant="teal">
                    {perm.scope === 'READ_AND_UPLOAD' ? 'Read & Upload' : 'Read-Only'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  <strong>Scope:</strong> {perm.recordTitle} &bull;{' '}
                  {perm.doctorSpecialization}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Granted {new Date(perm.grantedAt).toLocaleString()}
                  {perm.notes ? ` · "${perm.notes}"` : ''}
                </p>
              </div>

              {perm.isActive && (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={busyId === perm.id}
                  leftIcon={<ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />}
                  className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50"
                  onClick={() => void handleRevoke(perm.id)}
                >
                  Revoke Access
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
