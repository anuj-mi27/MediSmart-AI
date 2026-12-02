import { useCallback, useEffect, useState } from 'react';
import { AvailabilityCalendar } from '../../components/doctor/AvailabilityCalendar';
import { VerificationGateCard } from '../../components/doctor/VerificationGateCard';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ApiRequestError } from '../../services/authApi';
import { bookingApi, type DoctorAvailabilityConfig } from '../../services/bookingApi';

export function DoctorAvailabilityPage() {
  useDocumentTitle('Availability Schedule');
  const { user } = useAuth();

  const [config, setConfig] = useState<DoctorAvailabilityConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerificationGated, setIsVerificationGated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAvailability = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsVerificationGated(false);
    try {
      const res = await bookingApi.getDoctorAvailability();
      setConfig(res);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DOCTOR_VERIFICATION_PENDING') {
        setIsVerificationGated(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load availability settings.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  if (isLoading) return <LoadingSkeleton rows={4} />;

  if (isVerificationGated) {
    return (
      <VerificationGateCard
        status={user?.doctorProfile?.verificationStatus ?? 'PENDING'}
        featureName="Availability & Schedule Management"
      />
    );
  }

  if (error || !config) {
    return (
      <ErrorState
        title="Could not load availability"
        message={error ?? 'Unable to load availability schedule.'}
        onRetry={loadAvailability}
      />
    );
  }

  return <AvailabilityCalendar initialConfig={config} onUpdated={setConfig} />;
}
