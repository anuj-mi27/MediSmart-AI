import { useState } from 'react';
import { Info, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { DoctorCard } from '../components/doctors/DoctorCard';
import { DoctorProfileModal } from '../components/doctors/DoctorProfileModal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CardSkeletonGrid, EmptyState } from '../components/ui/StateFeedback';
import { SAMPLE_DOCTORS } from '../data/mockData';
import {
  useDoctorFilters,
  type ExperienceFilter,
  type SortOption,
} from '../hooks/useDoctorFilters';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { ConsultationMode, Doctor } from '../types';

export function DoctorsPage() {
  useDocumentTitle('Find Doctors');

  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const {
    searchQuery,
    setSearchQuery,
    selectedSpecialization,
    setSelectedSpecialization,
    experienceFilter,
    setExperienceFilter,
    modeFilter,
    setModeFilter,
    sortBy,
    setSortBy,
    specializations,
    filteredDoctors,
    hasActiveFilters,
    resetFilters,
  } = useDoctorFilters(SAMPLE_DOCTORS);

  const handleSimulateLoading = () => {
    setIsPreviewLoading(true);
    window.setTimeout(() => {
      setIsPreviewLoading(false);
    }, 900);
  };

  return (
    <div>
      {/* Header */}
      <section className="border-b border-slate-200 bg-slate-50/70 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <Badge variant="teal" className="mb-3">
                Doctor Discovery · Sample Data
              </Badge>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                Explore specialists.
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
                Search and filter clinicians by specialty, experience, and consultation mode.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleSimulateLoading}>
              Preview Loading State
            </Button>
          </div>

          {/* Sample disclaimer */}
          <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-teal-200 bg-white px-4 py-3 text-xs text-slate-700">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
            <p>
              <strong>Fictional Sample Directory:</strong> All doctors, qualifications, ratings,
              review counts, and availability slots shown below are fictional sample data for Phase
              1 UI demonstration. They do not represent real or verified physicians.
            </p>
          </div>
        </div>
      </section>

      {/* Search + Filter Bar + Directory */}
      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Card className="mb-8 bg-slate-50/60" padding="md">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Search input */}
              <div className="lg:col-span-5">
                <label htmlFor="doctor-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Search by name, specialty, or condition
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="doctor-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. Cardiology, Dr. Elena, Diabetes..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              {/* Specialization filter */}
              <div className="sm:col-span-4 lg:col-span-2">
                <label
                  htmlFor="filter-specialty"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Specialization
                </label>
                <select
                  id="filter-specialty"
                  value={selectedSpecialization}
                  onChange={(e) => setSelectedSpecialization(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {specializations.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              {/* Experience filter */}
              <div className="sm:col-span-4 lg:col-span-2">
                <label
                  htmlFor="filter-experience"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Experience
                </label>
                <select
                  id="filter-experience"
                  value={experienceFilter}
                  onChange={(e) => setExperienceFilter(e.target.value as ExperienceFilter)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="all">Any Experience</option>
                  <option value="5+">5+ Years</option>
                  <option value="10+">10+ Years</option>
                  <option value="15+">15+ Years</option>
                </select>
              </div>

              {/* Consultation mode */}
              <div className="sm:col-span-4 lg:col-span-3">
                <label
                  htmlFor="filter-mode"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Consultation Mode
                </label>
                <select
                  id="filter-mode"
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as ConsultationMode | 'All')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="All">All Modes</option>
                  <option value="Video & In-Person">Video &amp; In-Person</option>
                  <option value="Video Only">Video Only</option>
                  <option value="In-Person">In-Person</option>
                </select>
              </div>
            </div>

            {/* Results summary & sort */}
            <div className="mt-4 flex flex-col items-start justify-between gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  Showing <strong>{filteredDoctors.length}</strong> of{' '}
                  <strong>{SAMPLE_DOCTORS.length}</strong> fictional sample{' '}
                  {SAMPLE_DOCTORS.length === 1 ? 'profile' : 'profiles'}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ml-2 inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="sort-doctors" className="text-xs font-medium text-slate-500">
                  Sort by:
                </label>
                <select
                  id="sort-doctors"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                >
                  <option value="rating">Sample Rating (High to Low)</option>
                  <option value="experience">Experience (Most Years)</option>
                  <option value="name">Name (A–Z)</option>
                </select>
              </div>
            </div>
          </Card>

          {/* Directory states: Loading -> Empty -> Results */}
          {isPreviewLoading ? (
            <CardSkeletonGrid count={6} />
          ) : filteredDoctors.length === 0 ? (
            <EmptyState
              title="No sample doctors match your filters"
              description="Try clearing your search query or adjusting the specialization, experience, or consultation mode filters."
              actionLabel="Reset All Filters"
              onAction={resetFilters}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredDoctors.map((doctor) => (
                <DoctorCard key={doctor.id} doctor={doctor} onViewProfile={setSelectedDoctor} />
              ))}
            </div>
          )}
        </div>
      </section>

      <DoctorProfileModal doctor={selectedDoctor} onClose={() => setSelectedDoctor(null)} />
    </div>
  );
}
