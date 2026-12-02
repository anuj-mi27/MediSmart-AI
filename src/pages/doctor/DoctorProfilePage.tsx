import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { DoctorProfileForm } from '../../components/doctor/DoctorProfileForm';
import { ProfileCompletionCard } from '../../components/doctor/ProfileCompletionCard';
import { VerificationStatusCard } from '../../components/doctor/VerificationStatusCard';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { DoctorLayoutOutletContext } from '../../layouts/DoctorLayout';
import { ApiRequestError } from '../../services/authApi';
import { doctorApi, type DoctorProfileData } from '../../services/doctorApi';

export function DoctorProfilePage() {
  useDocumentTitle('My Profile');
  const { refreshSession } = useAuth();
  const { setProfileCompletionPercentage } = useOutletContext<DoctorLayoutOutletContext>();

  const [profile, setProfile] = useState<DoctorProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await doctorApi.getProfile();
      setProfile(res.profile);
      setProfileCompletionPercentage(res.profile.profileCompletion.percentage);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load doctor profile.');
    } finally {
      setIsLoading(false);
    }
  }, [setProfileCompletionPercentage]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSave = async (payload: {
    fullName: string;
    profilePhotoUrl: string | null;
    specialization?: string;
    qualification?: string;
    medicalRegistrationNumber?: string;
    experience: number;
    clinicName: string | null;
    clinicAddress: string | null;
    biography: string | null;
    consultationInfo: string | null;
  }) => {
    setIsSaving(true);
    setSaveError(null);
    setSuccessMessage(null);
    try {
      const res = await doctorApi.updateProfile(payload);
      setProfile(res.profile);
      setProfileCompletionPercentage(res.profile.profileCompletion.percentage);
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

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (loadError || !profile) {
    return (
      <ErrorState
        title="Unable to load doctor profile"
        message={loadError ?? 'Doctor profile unavailable.'}
        onRetry={loadProfile}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <VerificationStatusCard
          status={profile.verificationStatus}
          message={profile.verificationMessage}
          notes={profile.verificationNotes}
          submittedAt={profile.submittedAt}
        />
        <ProfileCompletionCard completion={profile.profileCompletion} showAction={false} />
      </div>

      <DoctorProfileForm
        profile={profile}
        onSave={handleSave}
        isSaving={isSaving}
        serverError={saveError}
        successMessage={successMessage}
      />
    </div>
  );
}
