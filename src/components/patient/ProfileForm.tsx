import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Lock, Save } from 'lucide-react';
import type { PatientProfileData } from '../../services/patientApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select } from '../ui/Input';

interface ProfileFormProps {
  profile: PatientProfileData;
  onSave: (payload: {
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
    address: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
  }) => Promise<void>;
  isSaving: boolean;
  serverError: string | null;
  successMessage: string | null;
}

const GENDER_OPTIONS = [
  { label: 'Prefer not to specify', value: '' },
  { label: 'Female', value: 'Female' },
  { label: 'Male', value: 'Male' },
  { label: 'Non-binary', value: 'Non-binary' },
  { label: 'Prefer not to say', value: 'Prefer not to say' },
];

export function ProfileForm({
  profile,
  onSave,
  isSaving,
  serverError,
  successMessage,
}: ProfileFormProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth);
  const [gender, setGender] = useState(profile.gender);
  const [address, setAddress] = useState(profile.address);
  const [emergencyContactName, setEmergencyContactName] = useState(profile.emergencyContactName);
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(profile.emergencyContactPhone);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setFullName(profile.fullName);
    setDateOfBirth(profile.dateOfBirth);
    setGender(profile.gender);
    setAddress(profile.address);
    setEmergencyContactName(profile.emergencyContactName);
    setEmergencyContactPhone(profile.emergencyContactPhone);
  }, [profile]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (dateOfBirth) {
      const parsed = new Date(dateOfBirth);
      if (Number.isNaN(parsed.getTime()) || parsed > new Date()) {
        next.dateOfBirth = 'Date of birth cannot be in the future.';
      }
    }
    if (emergencyContactPhone.trim()) {
      const digits = emergencyContactPhone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        next.emergencyContactPhone = 'Provide a valid emergency contact phone number (7–15 digits).';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    await onSave({
      fullName: fullName.trim(),
      dateOfBirth: dateOfBirth || null,
      gender: gender || null,
      address: address.trim() || null,
      emergencyContactName: emergencyContactName.trim() || null,
      emergencyContactPhone: emergencyContactPhone.trim() || null,
    });
  };

  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Personal &amp; Contact Information</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Keep your patient profile accurate for upcoming clinical visits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={profile.emailVerified ? 'emerald' : 'amber'}>
            Email {profile.emailVerified ? 'Verified' : 'Unverified'}
          </Badge>
          <Badge variant={profile.phoneVerified ? 'emerald' : 'amber'}>
            Phone {profile.phoneVerified ? 'Verified' : 'Unverified'}
          </Badge>
        </div>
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
        {/* Identity & Verified Contact */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="profile-fullname"
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
            disabled={isSaving}
            required
          />
          <div className="space-y-1.5">
            <label htmlFor="profile-role" className="block text-sm font-medium text-slate-700">
              Account Role
            </label>
            <div className="flex h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600">
              <span className="font-medium">{profile.role}</span>
              <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </div>
            <p className="text-xs text-slate-400">Account role cannot be modified by users.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="profile-email"
            label="Email Address"
            value={profile.email}
            disabled
            hint="Verified contact email (managed via account verification)."
          />
          <Input
            id="profile-phone"
            label="Phone Number"
            value={profile.phone}
            disabled
            hint="Verified mobile number (managed via SMS OTP)."
          />
        </div>

        {/* Optional Health Demographics */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="font-display text-sm font-bold text-slate-900">Additional Details (Optional)</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="profile-dob"
              label="Date of Birth"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              error={errors.dateOfBirth}
              disabled={isSaving}
            />
            <Select
              id="profile-gender"
              label="Gender"
              options={GENDER_OPTIONS}
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              disabled={isSaving}
            />
          </div>
          <div className="mt-4">
            <Input
              id="profile-address"
              label="Residential Address"
              placeholder="Street, City, State / Postal Code"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={isSaving}
            />
          </div>
        </div>

        {/* Emergency Contact */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="font-display text-sm font-bold text-slate-900">Emergency Contact (Optional)</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="profile-emergency-name"
              label="Contact Name"
              placeholder="e.g. Alex Morgan"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
              disabled={isSaving}
            />
            <Input
              id="profile-emergency-phone"
              label="Contact Phone"
              type="tel"
              placeholder="+1 555 234 5678"
              value={emergencyContactPhone}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
              error={errors.emergencyContactPhone}
              disabled={isSaving}
            />
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 pt-5">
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
