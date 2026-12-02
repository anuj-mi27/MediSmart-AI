import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, FolderOpen, Lock } from 'lucide-react';
import { DoctorPatientRecordsModal } from '../../components/doctor/DoctorPatientRecordsModal';
import { VerificationGateCard } from '../../components/doctor/VerificationGateCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { doctorApi, type DoctorConsultationNote } from '../../services/doctorApi';

export function DoctorConsultationsPage() {
  useDocumentTitle('Consultation Notes');
  const { user } = useAuth();

  const [consultations, setConsultations] = useState<DoctorConsultationNote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerificationGated, setIsVerificationGated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNote, setSelectedNote] = useState<DoctorConsultationNote | null>(null);
  const [recordsTarget, setRecordsTarget] = useState<{
    patientId: string;
    patientName: string;
  } | null>(null);

  const loadConsultations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsVerificationGated(false);
    try {
      const res = await doctorApi.getConsultations();
      setConsultations(res.consultations);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DOCTOR_VERIFICATION_PENDING') {
        setIsVerificationGated(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load consultation notes.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConsultations();
  }, [loadConsultations]);

  if (isLoading) return <LoadingSkeleton rows={4} />;

  if (isVerificationGated) {
    return (
      <VerificationGateCard
        status={user?.doctorProfile?.verificationStatus ?? 'PENDING'}
        featureName="Consultation Management & Clinical Notes"
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Consultation Management
              </h2>
              <Badge variant="teal">Clinician-Scoped</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Protected workspace for consultation summaries, clinical notes, and follow-up plans.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            Consultation notes are strictly scoped to the authoring verified clinician. Interactive
            note authoring ties into Phase 6 &amp; Phase 7 consultation sessions.
          </span>
        </div>
      </Card>

      {error ? (
        <ErrorState
          title="Could not load consultation notes"
          message={error}
          onRetry={loadConsultations}
        />
      ) : consultations.length === 0 ? (
        <EmptyState
          title="No consultation records yet"
          description="Consultation notes and follow-up documentation will appear here after completed patient consultations in Phase 6."
          icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-3">
          {consultations.map((note) => (
            <Card key={note.id} hoverable padding="md" className="flex items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {note.patientName}
                  </h3>
                  <Badge variant="teal">{note.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Updated {new Date(note.updatedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() =>
                    setRecordsTarget({
                      patientId: note.patientId,
                      patientName: note.patientName,
                    })
                  }
                >
                  Patient Records
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSelectedNote(note)}>
                  Open Notes
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <DoctorPatientRecordsModal
        patientId={recordsTarget?.patientId ?? null}
        patientName={recordsTarget?.patientName ?? 'Patient Records'}
        subtitle="Consultation Medical Documents"
        onClose={() => setRecordsTarget(null)}
      />

      <Modal
        isOpen={Boolean(selectedNote)}
        onClose={() => setSelectedNote(null)}
        title={`Consultation · ${selectedNote?.patientName ?? ''}`}
        subtitle={selectedNote?.status}
      >
        {selectedNote && (
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Clinical Notes
              </p>
              <p className="mt-1">{selectedNote.subjectiveNotes || 'None recorded'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Assessment
              </p>
              <p className="mt-1">{selectedNote.assessment || 'None recorded'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Follow-Up Notes
              </p>
              <p className="mt-1">{selectedNote.followUpNotes || 'None recorded'}</p>
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedNote(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
