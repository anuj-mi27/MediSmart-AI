import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Search,
  Stethoscope,
  Video,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  bookingApi,
  type PublicVerifiedDoctorSummary,
} from '../../services/bookingApi';

export function PatientDoctorsPage() {
  useDocumentTitle('Find Verified Doctors');

  const [doctors, setDoctors] = useState<PublicVerifiedDoctorSummary[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [specializationFilter, setSpecializationFilter] = useState('ALL');
  const [experienceFilter, setExperienceFilter] = useState('0');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('AVAILABILITY_SOONEST');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDoctors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await bookingApi.listDoctors({
        q: searchQuery.trim() || undefined,
        specialization: specializationFilter,
        minExperience: Number(experienceFilter) || 0,
        mode: modeFilter,
        availability: availabilityFilter,
        sortBy,
        limit: 24,
      });
      setDoctors(res.doctors);
      setSpecializations(res.specializations);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load verified doctors directory.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    searchQuery,
    specializationFilter,
    experienceFilter,
    modeFilter,
    availabilityFilter,
    sortBy,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDoctors();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDoctors]);

  const clearFilters = () => {
    setSearchQuery('');
    setSpecializationFilter('ALL');
    setExperienceFilter('0');
    setModeFilter('ALL');
    setAvailabilityFilter('ALL');
    setSortBy('AVAILABILITY_SOONEST');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
        <CheckCircle2
          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
          aria-hidden="true"
        />
        <span>
          <strong>Verified Clinician Directory:</strong> Only credential-verified, active
          physicians on MediSmart AI are listed here. Real-time slots are loaded directly
          from each doctor&apos;s published clinic schedule.
        </span>
      </div>

      <Card padding="md">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label
              htmlFor="patient-doc-search"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Search verified doctors
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="patient-doc-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, specialty, qualification, clinic..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          <div>
            <Select
              label="Specialization"
              id="patient-doc-specialty"
              value={specializationFilter}
              onChange={(e) => setSpecializationFilter(e.target.value)}
              options={[
                { label: 'All Specializations', value: 'ALL' },
                ...specializations.map((spec) => ({ label: spec, value: spec })),
              ]}
            />
          </div>

          <div>
            <Select
              label="Experience"
              id="patient-doc-experience"
              value={experienceFilter}
              onChange={(e) => setExperienceFilter(e.target.value)}
              options={[
                { label: 'Any experience', value: '0' },
                { label: '5+ years', value: '5' },
                { label: '10+ years', value: '10' },
                { label: '15+ years', value: '15' },
              ]}
            />
          </div>

          <div>
            <Select
              label="Availability"
              id="patient-doc-availability"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              options={[
                { label: 'Any schedule', value: 'ALL' },
                { label: 'Available Today', value: 'TODAY' },
                { label: 'Available This Week', value: 'THIS_WEEK' },
                { label: 'Schedule Configured', value: 'CONFIGURED' },
              ]}
            />
          </div>

          <div>
            <Select
              label="Mode & Sort"
              id="patient-doc-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              options={[
                { label: 'All Modes', value: 'ALL' },
                { label: 'Video & In-Person', value: 'Video & In-Person' },
                { label: 'Video Only', value: 'Video Only' },
                { label: 'In-Person', value: 'In-Person' },
              ]}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-xs font-medium text-slate-500">
            {isLoading
              ? 'Loading verified clinicians...'
              : `Showing ${doctors.length} verified clinician${doctors.length === 1 ? '' : 's'}`}
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="patient-doc-sort" className="text-xs font-medium text-slate-500">
              Sort:
            </label>
            <select
              id="patient-doc-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="AVAILABILITY_SOONEST">Soonest Availability</option>
              <option value="EXPERIENCE_DESC">Most Experienced</option>
              <option value="NAME_ASC">Name (A–Z)</option>
            </select>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState
          title="Unable to load doctors directory"
          message={error}
          onRetry={loadDoctors}
        />
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={<Stethoscope className="h-6 w-6" aria-hidden="true" />}
          title="No verified doctors match your criteria"
          description="Try broadening your search, specialization, or availability filters to discover available clinicians."
          actionLabel="Reset All Filters"
          onAction={clearFilters}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {doctors.map((doctor) => (
            <Card
              key={doctor.doctorId}
              hoverable
              padding="lg"
              className="flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 font-display text-sm font-bold text-teal-800">
                      {doctor.fullName
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {doctor.fullName}
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {doctor.specialization}
                      </p>
                    </div>
                  </div>
                  <Badge variant="emerald">Verified</Badge>
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <Award className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>
                      {doctor.qualification} &bull; {doctor.experience} yr
                      {doctor.experience === 1 ? '' : 's'} exp.
                    </span>
                  </p>
                  {doctor.clinicName && (
                    <p className="flex items-center gap-2">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>
                        {doctor.clinicName}
                        {doctor.clinicAddress ? ` — ${doctor.clinicAddress}` : ''}
                      </span>
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <Video className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>
                      {doctor.supportedModes.length > 0
                        ? doctor.supportedModes.join(' • ')
                        : 'Consultation modes pending schedule'}
                    </span>
                  </p>
                </div>

                <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <CalendarClock
                      className="h-3.5 w-3.5 text-teal-600"
                      aria-hidden="true"
                    />
                    {doctor.nextAvailableDate && doctor.nextAvailableTimeLabel
                      ? `Next slot: ${doctor.nextAvailableDate} at ${doctor.nextAvailableTimeLabel}`
                      : doctor.hasConfiguredAvailability
                        ? 'Check calendar for upcoming slots'
                        : 'Availability schedule not yet published'}
                  </p>
                  {doctor.availableDays.length > 0 && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Days: {doctor.availableDays.join(', ')} ({doctor.slotDurationMinutes} min slots)
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <span className="text-[11px] font-medium text-slate-500">
                  {doctor.requiresApproval ? 'Doctor approval' : 'Instant booking'}
                </span>
                <Link to={`/patient/doctors/${doctor.doctorId}`}>
                  <Button size="sm">View Profile &amp; Book</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
