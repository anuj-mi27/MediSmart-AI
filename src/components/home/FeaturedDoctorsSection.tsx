import { useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { SAMPLE_DOCTORS } from '../../data/mockData';
import type { Doctor } from '../../types';
import { DoctorCard } from '../doctors/DoctorCard';
import { DoctorProfileModal } from '../doctors/DoctorProfileModal';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/SectionHeader';

export function FeaturedDoctorsSection() {
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const featured = SAMPLE_DOCTORS.slice(0, 3);

  return (
    <section className="border-b border-slate-200/80 bg-slate-50/70 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <SectionHeader
            align="left"
            eyebrow="Clinician Discovery Preview"
            title="Featured sample specialists"
            description="Browse how patients will explore clinician backgrounds, consultation modes, and availability across specialties."
          />
          <Button
            variant="outline"
            to="/doctors"
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            className="shrink-0"
          >
            View All Sample Doctors
          </Button>
        </div>

        <div className="mt-6 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <Info className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            <strong>Sample Data Notice:</strong> All doctor names, qualifications, ratings, and
            appointment slots below are fictional placeholders for Phase 1 demonstration.
          </span>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featured.map((doctor) => (
            <DoctorCard key={doctor.id} doctor={doctor} onViewProfile={setSelectedDoctor} />
          ))}
        </div>
      </div>

      <DoctorProfileModal doctor={selectedDoctor} onClose={() => setSelectedDoctor(null)} />
    </section>
  );
}
