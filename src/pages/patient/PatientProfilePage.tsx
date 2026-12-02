import { useCallback, useEffect, useState } from 'react';
import { ProfileForm } from '../../components/patient/ProfileForm';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { patientApi, type PatientProfileData } from '../../services/patientApi';

export function PatientProfilePage() {
  useDocumentTitle('My Profile');
  const { refreshSession } = useAuth();

  const [profile, setProfile] = useState<PatientProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await patientApi.getProfile();
      setProfile(res.profile);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load profile.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSave = async (payload: {
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
    address: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
  }) => {
    setIsSaving(true);
    setSaveError(null);
    setSuccessMessage(null);
    try {
      const res = await patientApi.updateProfile(payload);
      setProfile(res.profile);
      setSuccessMessage(res.message);
      await refreshSession();
    } catch (err) {
      setSaveError(
        err instanceof ApiRequestError
          ? err.message
          : 'Unable to save profile changes right now.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <LoadingSkeleton rows={5} />;
  }

  if (loadError || !profile) {
    return (
      <ErrorState
        title="Unable to load patient profile"
        message={loadError ?? 'Profile could not be retrieved.'}
        onRetry={loadProfile}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card padding="md" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Profile Completion
          </p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900">
            {profile.profileCompletion.percentage}% Complete
          </p>
          <p className="text-xs text-slate-500">
            {profile.profileCompletion.completedFields} of {profile.profileCompletion.totalFields}{' '}
            recommended items verified or filled.
          </p>
        </div>
        <div className="w-full sm:w-56">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-300"
              style={{ width: `${profile.profileCompletion.percentage}%` }}
            />
          </div>
          <div className="mt-2 flex justify-end">
            <Badge variant="neutral">Status: {profile.accountStatus}</Badge>
          </div>
        </div>
      </Card>

      <ProfileForm
        profile={profile}
        onSave={handleSave}
        isSaving={isSaving}
        serverError={saveError}
        successMessage={successMessage}
      />
    </div>
  );
}
