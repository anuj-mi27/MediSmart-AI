import { BriefcaseMedical, Calendar, Globe, Info, MapPin, Star, Video } from 'lucide-react';
import type { Doctor } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface DoctorProfileModalProps {
  doctor: Doctor | null;
  onClose: () => void;
}

export function DoctorProfileModal({ doctor, onClose }: DoctorProfileModalProps) {
  if (!doctor) return null;

  return (
    <Modal
      isOpen={Boolean(doctor)}
      onClose={onClose}
      title={doctor.name}
      subtitle={`${doctor.specialization} · ${doctor.qualification}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Sample notice */}
        <div className="flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <p>
            <strong>Fictional Sample Profile:</strong> This clinician profile, rating, and availability
            slot are sample data for Phase 1 frontend demonstration only. Real clinician verification
            and live appointment booking launch in Phase 2.
          </p>
        </div>

        {/* Key metadata */}
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <BriefcaseMedical className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
            <span>{doctor.experienceYears} years sample experience</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>{doctor.sampleRating.toFixed(1)}</strong> ({doctor.sampleReviewCount} sample
              reviews)
            </span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <Video className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
            <span>{doctor.consultationMode}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700">
            <MapPin className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
            <span>{doctor.location}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-slate-700 sm:col-span-2">
            <Globe className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
            <span>Languages: {doctor.languages.join(', ')}</span>
          </div>
        </div>

        {/* Overview */}
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
            Profile Overview
          </h4>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">{doctor.bio}</p>
        </div>

        {/* Focus areas */}
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
            Sample Focus Areas
          </h4>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {doctor.focusAreas.map((area) => (
              <Badge key={area} variant="navy">
                {area}
              </Badge>
            ))}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Calendar className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <span>Next sample slot: {doctor.nextAvailable}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button variant="primary" to="/register?role=patient">
              Register to Book (Phase 2)
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
