import { BriefcaseMedical, MapPin, Star, Video } from 'lucide-react';
import type { Doctor } from '../../types';
import { cn } from '../../utils/cn';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface DoctorCardProps {
  doctor: Doctor;
  onViewProfile: (doctor: Doctor) => void;
}

const AVATAR_TONES: Record<Doctor['avatarTone'], string> = {
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  navy: 'bg-slate-100 text-navy-900 border-slate-300',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function DoctorCard({ doctor, onViewProfile }: DoctorCardProps) {
  return (
    <Card hoverable className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                'flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border font-display text-base font-bold',
                AVATAR_TONES[doctor.avatarTone]
              )}
              aria-hidden="true"
            >
              {doctor.avatarInitials}
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">{doctor.name}</h3>
              <p className="text-sm font-medium text-teal-700">{doctor.specialization}</p>
              <p className="mt-0.5 text-xs text-slate-500">{doctor.qualification}</p>
            </div>
          </div>
          <Badge variant="neutral" className="shrink-0">
            Sample
          </Badge>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <BriefcaseMedical className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{doctor.experienceYears} yrs experience</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="font-semibold text-slate-800">{doctor.sampleRating.toFixed(1)}</span>
            <span className="text-slate-400">({doctor.sampleReviewCount} sample)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Video className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{doctor.consultationMode}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{doctor.location.replace(' (Sample)', '')}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {doctor.focusAreas.map((area) => (
            <span
              key={area}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
            >
              {area}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="text-xs">
          <span className="block text-slate-400">Sample slot</span>
          <span className="font-medium text-slate-700">{doctor.nextAvailable}</span>
        </div>
        <Button variant="outline" size="sm" onClick={() => onViewProfile(doctor)}>
          View Profile
        </Button>
      </div>
    </Card>
  );
}
