import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, Save } from 'lucide-react';
import type { DoctorProfileData } from '../../services/doctorApi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select, Textarea } from '../ui/Input';

interface DoctorProfileFormProps {
  profile: DoctorProfileData;
  onSave: (payload: {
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
  }) => Promise<void>;
  isSaving: boolean;
  serverError: string | null;
  successMessage: string | null;
}

const SPECIALIZATION_OPTIONS = [
  { label: 'Cardiology', value: 'Cardiology' },
  { label: 'Internal Medicine', value: 'Internal Medicine' },
  { label: 'Dermatology', value: 'Dermatology' },
  { label: 'Pediatrics', value: 'Pediatrics' },
  { label: 'Endocrinology', value: 'Endocrinology' },
  { label: 'Neurology', value: 'Neurology' },
  { label: 'General Practice', value: 'General Practice' },
];

export function DoctorProfileForm({
  profile,
  onSave,
  isSaving,
  serverError,
  successMessage,
}: DoctorProfileFormProps) {
  const isVerified = profile.verificationStatus === 'VERIFIED';

  const [fullName, setFullName] = useState(profile.fullName);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(profile.profilePhotoUrl);
  const [specialization, setSpecialization] = useState(profile.specialization);
  const [qualification, setQualification] = useState(profile.qualification);
  const [medicalRegistrationNumber, setMedicalRegistrationNumber] = useState(
    profile.medicalRegistrationNumber
  );
  const [experience, setExperience] = useState(String(profile.experience));
  const [clinicName, setClinicName] = useState(profile.clinicName);
  const [clinicAddress, setClinicAddress] = useState(profile.clinicAddress);
  const [biography, setBiography] = useState(profile.biography);
  const [consultationInfo, setConsultationInfo] = useState(profile.consultationInfo);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setFullName(profile.fullName);
    setProfilePhotoUrl(profile.profilePhotoUrl);
    setSpecialization(profile.specialization);
    setQualification(profile.qualification);
    setMedicalRegistrationNumber(profile.medicalRegistrationNumber);
    setExperience(String(profile.experience));
    setClinicName(profile.clinicName);
    setClinicAddress(profile.clinicAddress);
    setBiography(profile.biography);
    setConsultationInfo(profile.consultationInfo);
  }, [profile]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (profilePhotoUrl.trim()) {
      try {
        const u = new URL(profilePhotoUrl.trim());
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          next.profilePhotoUrl = 'Photo URL must use http:// or https://.';
        }
      } catch {
        next.profilePhotoUrl = 'Please enter a valid image URL.';
      }
    }
    if (!isVerified) {
      if (!specialization.trim()) next.specialization = 'Specialization is required.';
      if (qualification.trim().length < 2) next.qualification = 'Qualification is required.';
      if (medicalRegistrationNumber.trim().length < 4) {
        next.medicalRegistrationNumber = 'Valid registration number is required.';
      }
    }
    const expNum = Number(experience);
    if (experience === '' || Number.isNaN(expNum) || !Number.isInteger(expNum) || expNum < 0 || expNum > 70) {
      next.experience = 'Experience must be a whole number between 0 and 70.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    await onSave({
      fullName: fullName.trim(),
      profilePhotoUrl: profilePhotoUrl.trim() || null,
      ...(isVerified
        ? {}
        : {
            specialization: specialization.trim(),
            qualification: qualification.trim(),
            medicalRegistrationNumber: medicalRegistrationNumber.trim(),
          }),
      experience: Number(experience),
      clinicName: clinicName.trim() || null,
      clinicAddress: clinicAddress.trim() || null,
      biography: biography.trim() || null,
      consultationInfo: consultationInfo.trim() || null,
    });
  };

  return (
    <Card padding="lg">
      <div className="border-b border-slate-100 pb-5">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Professional &amp; Personal Profile
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Keep your clinical biography, practice address, and consultation details complete.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
        {/* Personal Information */}
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">Personal Information</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="doc-fullname"
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={errors.fullName}
              disabled={isSaving}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Account Role</label>
              <div className="flex h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600">
                <span className="font-medium">{profile.role}</span>
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-400">Role cannot be modified.</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="doc-email"
              label="Email"
              value={profile.email}
              disabled
              hint={`Email verification: ${profile.emailVerified ? 'Verified' : 'Pending'}`}
            />
            <Input
              id="doc-phone"
              label="Phone"
              value={profile.phone}
              disabled
              hint={`Phone verification: ${profile.phoneVerified ? 'Verified' : 'Pending'}`}
            />
          </div>

          <div className="mt-4">
            <Input
              id="doc-photo-url"
              label="Profile Photo URL"
              placeholder="https://example.com/doctor-portrait.jpg"
              value={profilePhotoUrl}
              onChange={(e) => setProfilePhotoUrl(e.target.value)}
              error={errors.profilePhotoUrl}
              hint="Optional professional portrait URL (https://)."
              disabled={isSaving}
            />
          </div>
        </div>

        {/* Professional Information */}
        <div className="border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Professional Credentials
            </h3>
            {isVerified && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Verified credentials locked against arbitrary changes
              </span>
            )}
          </div>

          {isVerified && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              <span>
                Specialization, qualification, and medical registration number are locked after
                administrator verification. Contact support to request a formal credential update.
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="doc-specialization"
              label="Specialization"
              options={SPECIALIZATION_OPTIONS}
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              error={errors.specialization}
              disabled={isSaving || isVerified}
              required
            />
            <Input
              id="doc-qualification"
              label="Qualification"
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
              error={errors.qualification}
              disabled={isSaving || isVerified}
              required
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="doc-reg-number"
              label="Medical Registration Number"
              value={medicalRegistrationNumber}
              onChange={(e) => setMedicalRegistrationNumber(e.target.value)}
              error={errors.medicalRegistrationNumber}
              disabled={isSaving || isVerified}
              required
            />
            <Input
              id="doc-experience"
              label="Years of Experience"
              type="number"
              min={0}
              max={70}
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              error={errors.experience}
              disabled={isSaving}
              required
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="doc-clinic-name"
              label="Clinic / Hospital Name"
              placeholder="e.g. Boston Care Center"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              disabled={isSaving}
            />
            <Input
              id="doc-clinic-address"
              label="Clinic Address (Optional)"
              placeholder="Street, Suite, City"
              value={clinicAddress}
              onChange={(e) => setClinicAddress(e.target.value)}
              disabled={isSaving}
            />
          </div>

          <div className="mt-4">
            <Textarea
              id="doc-biography"
              label="Professional Biography"
              placeholder="Describe your clinical training, areas of focus, and patient care philosophy..."
              value={biography}
              onChange={(e) => setBiography(e.target.value)}
              disabled={isSaving}
              hint="Include at least 20 characters to mark Biography complete."
            />
          </div>

          <div className="mt-4">
            <Textarea
              id="doc-consultation-info"
              label="Consultation Information (Optional)"
              placeholder="e.g. Video and in-person consultations; 20-minute standard follow-up slots..."
              value={consultationInfo}
              onChange={(e) => setConsultationInfo(e.target.value)}
              disabled={isSaving}
              className="min-h-[88px]"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-5">
          <Button
            type="submit"
            variant="primary"
            isLoading={isSaving}
            leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            Save Changes
          </Button>
        </div>
      </form>
    </Card>
  );
}
