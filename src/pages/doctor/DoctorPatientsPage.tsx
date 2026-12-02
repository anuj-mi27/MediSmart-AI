import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Search, Users } from 'lucide-react';
import { DoctorPatientRecordsModal } from '../../components/doctor/DoctorPatientRecordsModal';
import { VerificationGateCard } from '../../components/doctor/VerificationGateCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { doctorApi, type DoctorAuthorizedPatient } from '../../services/doctorApi';

export function DoctorPatientsPage() {
  useDocumentTitle('Authorized Patients');
  const { user } = useAuth();

  const [patients, setPatients] = useState<DoctorAuthorizedPatient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isVerificationGated, setIsVerificationGated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<DoctorAuthorizedPatient | null>(null);

  const loadPatients = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsVerificationGated(false);
    try {
      const res = await doctorApi.getPatients();
      setPatients(res.patients);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DOCTOR_VERIFICATION_PENDING') {
        setIsVerificationGated(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load authorized patients.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.fullName.toLowerCase().includes(q));
  }, [patients, searchQuery]);

  if (isLoading) return <LoadingSkeleton rows={4} />;

  if (isVerificationGated) {
    return (
      <VerificationGateCard
        status={user?.doctorProfile?.verificationStatus ?? 'PENDING'}
        featureName="Authorized Patient Records"
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Authorized Patients
              </h2>
              <Badge variant="teal">Consent &amp; Relationship Scoped</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Only patients with an authorized appointment or consultation relationship with you
              appear here.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search authorized patients..."
              aria-label="Search authorized patients"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            Platform-wide patient directories are never exposed to clinicians. You can view and
            download records strictly linked to your visits or shared via patient consent.
          </span>
        </div>
      </Card>

      {error ? (
        <ErrorState title="Could not load patients" message={error} onRetry={loadPatients} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No authorized patients yet"
          description="Patients appear here once they have a scheduled consultation or consented care relationship with your verified profile (Phase 6 & Phase 7)."
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((patient) => (
            <Card key={patient.patientId} hoverable padding="md" className="flex items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {patient.fullName}
                  </h3>
                  {patient.hasSharedConsent && (
                    <Badge variant="emerald">Consent Shared</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {patient.appointmentCount} authorized{' '}
                  {patient.appointmentCount === 1 ? 'visit' : 'visits'} · Last activity{' '}
                  {new Date(patient.lastAppointmentDate).toLocaleDateString()}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelectedPatient(patient)}>
                View Records
              </Button>
            </Card>
          ))}
        </div>
      )}

      <DoctorPatientRecordsModal
        patientId={selectedPatient?.patientId ?? null}
        patientName={selectedPatient?.fullName ?? 'Patient Records'}
        subtitle={
          selectedPatient
            ? `${selectedPatient.appointmentCount} authorized visit(s)${
                selectedPatient.gender ? ` · ${selectedPatient.gender}` : ''
              }`
            : undefined
        }
        onClose={() => setSelectedPatient(null)}
      />
    </div>
  );
}
