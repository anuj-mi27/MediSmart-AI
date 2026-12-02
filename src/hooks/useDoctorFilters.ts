import { useMemo, useState } from 'react';
import type { ConsultationMode, Doctor } from '../types';

export type ExperienceFilter = 'all' | '5+' | '10+' | '15+';
export type SortOption = 'rating' | 'experience' | 'name';

export function useDoctorFilters(doctors: Doctor[]) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialization, setSelectedSpecialization] = useState<string>('All');
  const [experienceFilter, setExperienceFilter] = useState<ExperienceFilter>('all');
  const [modeFilter, setModeFilter] = useState<ConsultationMode | 'All'>('All');
  const [sortBy, setSortBy] = useState<SortOption>('rating');

  const specializations = useMemo(() => {
    const unique = Array.from(new Set(doctors.map((d) => d.specialization))).sort();
    return ['All', ...unique];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = doctors.filter((doctor) => {
      const matchesQuery =
        query === '' ||
        doctor.name.toLowerCase().includes(query) ||
        doctor.specialization.toLowerCase().includes(query) ||
        doctor.qualification.toLowerCase().includes(query) ||
        doctor.focusAreas.some((area) => area.toLowerCase().includes(query));

      const matchesSpec =
        selectedSpecialization === 'All' || doctor.specialization === selectedSpecialization;

      const matchesExp =
        experienceFilter === 'all' ||
        (experienceFilter === '5+' && doctor.experienceYears >= 5) ||
        (experienceFilter === '10+' && doctor.experienceYears >= 10) ||
        (experienceFilter === '15+' && doctor.experienceYears >= 15);

      const matchesMode = modeFilter === 'All' || doctor.consultationMode === modeFilter;

      return matchesQuery && matchesSpec && matchesExp && matchesMode;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'rating') return b.sampleRating - a.sampleRating;
      if (sortBy === 'experience') return b.experienceYears - a.experienceYears;
      return a.name.localeCompare(b.name);
    });
  }, [doctors, searchQuery, selectedSpecialization, experienceFilter, modeFilter, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSpecialization !== 'All' ||
    experienceFilter !== 'all' ||
    modeFilter !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSpecialization('All');
    setExperienceFilter('all');
    setModeFilter('All');
    setSortBy('rating');
  };

  return {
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
  };
}
