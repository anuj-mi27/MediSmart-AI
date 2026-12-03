import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Stethoscope, User } from 'lucide-react';
import { PasswordInput } from '../components/auth/PasswordInput';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ApiRequestError, authApi } from '../services/authApi';
import { cn } from '../utils/cn';
import { isValidEmail, isValidPhone } from '../utils/validation';

type RegistrationRole = 'patient' | 'doctor';

const SPECIALIZATION_OPTIONS = [
  { label: 'Select specialization', value: '' },
  { label: 'Cardiology', value: 'Cardiology' },
  { label: 'Internal Medicine', value: 'Internal Medicine' },
  { label: 'Dermatology', value: 'Dermatology' },
  { label: 'Pediatrics', value: 'Pediatrics' },
  { label: 'Endocrinology', value: 'Endocrinology' },
  { label: 'Neurology', value: 'Neurology' },
  { label: 'General Practice', value: 'General Practice' },
];

function getPasswordErrors(password: string): string | undefined {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Include at least one special character.';
  return undefined;
}

export function RegisterPage({ defaultRole }: { defaultRole?: RegistrationRole }) {
  useDocumentTitle('Register');
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const resolvedRole: RegistrationRole =
    defaultRole ?? (searchParams.get('role') === 'doctor' ? 'doctor' : 'patient');

  const [role, setRole] = useState<RegistrationRole>(resolvedRole);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingEmailRetry, setPendingEmailRetry] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Shared fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Doctor-only fields
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');
  const [medicalRegistrationNumber, setMedicalRegistrationNumber] = useState('');
  const [experience, setExperience] = useState('');
  const [clinicName, setClinicName] = useState('');

  useEffect(() => {
    if (defaultRole) {
      setRole(defaultRole);
      return;
    }
    const paramRole = searchParams.get('role');
    if (paramRole === 'doctor' || paramRole === 'patient') {
      setRole(paramRole);
    }
  }, [defaultRole, searchParams]);

  const handleRoleChange = (nextRole: RegistrationRole) => {
    setRole(nextRole);
    setErrors({});
    setServerError(null);
    if (!defaultRole) {
      setSearchParams({ role: nextRole }, { replace: true });
    } else {
      navigate(nextRole === 'doctor' ? '/register/doctor' : '/register/patient', {
        replace: true,
      });
    }
  };

  const validateFields = (): Record<string, string> => {
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = 'Please enter your full name.';
    if (!isValidEmail(email)) nextErrors.email = 'Please enter a valid email address.';
    if (!isValidPhone(phone)) nextErrors.phone = 'Please enter a valid phone number (7–15 digits).';

    const pwError = getPasswordErrors(password);
    if (pwError) nextErrors.password = pwError;
    if (confirmPassword !== password || !confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptTerms) {
      nextErrors.acceptTerms = 'You must accept the Terms of Service and Privacy Policy.';
    }

    if (role === 'doctor') {
      if (!specialization.trim()) nextErrors.specialization = 'Please select a specialization.';
      if (qualification.trim().length < 2) nextErrors.qualification = 'Please enter your qualification.';
      if (medicalRegistrationNumber.trim().length < 4) {
        nextErrors.medicalRegistrationNumber = 'Enter a valid medical registration number.';
      }
      const expNum = Number(experience);
      if (experience === '' || Number.isNaN(expNum) || !Number.isInteger(expNum) || expNum < 0 || expNum > 70) {
        nextErrors.experience = 'Enter years of experience as a whole number (0–70).';
      }
    }

    return nextErrors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setPendingEmailRetry(false);

    const nextErrors = validateFields();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const response =
        role === 'patient'
          ? await authApi.registerPatient({
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              confirmPassword,
              acceptTerms: true,
            })
          : await authApi.registerDoctor({
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              confirmPassword,
              specialization: specialization.trim(),
              qualification: qualification.trim(),
              medicalRegistrationNumber: medicalRegistrationNumber.trim(),
              experience: Number(experience),
              clinicName: clinicName.trim() || undefined,
              acceptTerms: true,
            });

      // Only populate authenticated user state if Supabase returned an active session.
      // When email confirmation is enabled, session is null until the user clicks the email link.
      const { getSupabaseAccessToken } = await import('../lib/supabase');
      const token = await getSupabaseAccessToken();
      if (token) {
        setUser(response.user);
      } else {
        setUser(null);
      }

      navigate('/verify-pending', {
        replace: true,
        state: {
          justRegistered: true,
          pendingEmail: response.user.email,
          pendingRole: response.user.role,
          patientCode: response.user.patientCode,
          doctorCode: response.user.doctorProfile?.doctorCode,
          doctorVerificationStatus: response.user.doctorProfile?.verificationStatus,
          message: response.message,
        },
      });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setServerError(err.message);
        if (err.code === 'EMAIL_PENDING_VERIFICATION') {
          setPendingEmailRetry(true);
        }
        if (err.details) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.details)) {
            if (messages[0]) mapped[key] = messages[0];
          }
          setErrors((prev) => ({ ...prev, ...mapped }));
        }
      } else {
        setServerError('Unable to complete registration right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordRequirements = [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'Uppercase & lowercase', met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { label: 'Number & symbol', met: /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) },
  ];

  return (
    <Card padding="lg" className="shadow-sm">
      <div className="border-b border-slate-100 pb-5">
        <Badge variant="teal" className="mb-2.5">
          Account Onboarding
        </Badge>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Create your MediSmart AI account
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Select a Patient or Doctor registration workflow below.
        </p>

        {/* Role Selector */}
        <div
          className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
          role="tablist"
          aria-label="Registration type"
        >
          <button
            type="button"
            role="tab"
            aria-selected={role === 'patient'}
            onClick={() => handleRoleChange('patient')}
            disabled={isSubmitting}
            className={cn(
              'flex items-center gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer disabled:opacity-60',
              role === 'patient'
                ? 'border-teal-600 bg-teal-50/70 text-teal-950'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            )}
          >
            <div
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
                role === 'patient'
                  ? 'border-teal-300 bg-white text-teal-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              )}
            >
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold">Register as Patient</p>
              <p className="text-xs text-slate-500">Personal health portal</p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={role === 'doctor'}
            onClick={() => handleRoleChange('doctor')}
            disabled={isSubmitting}
            className={cn(
              'flex items-center gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer disabled:opacity-60',
              role === 'doctor'
                ? 'border-teal-600 bg-teal-50/70 text-teal-950'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            )}
          >
            <div
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
                role === 'doctor'
                  ? 'border-teal-300 bg-white text-teal-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              )}
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold">Register as Doctor</p>
              <p className="text-xs text-slate-500">Clinician verification flow</p>
            </div>
          </button>
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <div className="space-y-1">
            <p>{serverError}</p>
            {pendingEmailRetry && (
              <Link
                to="/verify-pending"
                state={{ pendingEmail: email.trim() }}
                className="inline-block text-xs font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-800"
              >
                Resend verification email
              </Link>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <Input
          id="reg-fullname"
          label="Full Name"
          placeholder={role === 'doctor' ? 'Dr. Elena Rostova' : 'Jordan Morgan'}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          disabled={isSubmitting}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="reg-email"
            label="Email"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={isSubmitting}
            required
          />
          <Input
            id="reg-phone"
            label="Phone Number"
            type="tel"
            placeholder="+1 555 234 5678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
            disabled={isSubmitting}
            required
          />
        </div>

        {role === 'doctor' && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Clinician Credentials
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="reg-specialization"
                label="Medical Specialization"
                options={SPECIALIZATION_OPTIONS}
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                error={errors.specialization}
                disabled={isSubmitting}
                required
              />
              <Input
                id="reg-qualification"
                label="Qualification"
                placeholder="e.g. MD, FACC"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                error={errors.qualification}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="reg-med-number"
                label="Medical Registration Number"
                placeholder="e.g. MED-2026-84920"
                value={medicalRegistrationNumber}
                onChange={(e) => setMedicalRegistrationNumber(e.target.value)}
                error={errors.medicalRegistrationNumber}
                disabled={isSubmitting}
                required
              />
              <Input
                id="reg-experience"
                label="Experience (Years)"
                type="number"
                min={0}
                max={70}
                placeholder="e.g. 8"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                error={errors.experience}
                disabled={isSubmitting}
                required
              />
            </div>

            <Input
              id="reg-clinic"
              label="Clinic / Hospital Name (Optional)"
              placeholder="e.g. Boston Care Center"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              error={errors.clinicName}
              disabled={isSubmitting}
            />

            <div className="flex items-start gap-2 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              <span>
                Doctor accounts remain in a <strong>Pending Verification</strong> state and do not
                receive clinical privileges until verified by an administrator in Phase 3.
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PasswordInput
            id="reg-password"
            label="Password"
            placeholder="Strong password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={isSubmitting}
            required
          />
          <PasswordInput
            id="reg-confirm-password"
            label="Confirm Password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            disabled={isSubmitting}
            required
          />
        </div>

        {/* Password strength indicators */}
        <div className="flex flex-wrap gap-3 text-xs">
          {passwordRequirements.map((reqItem) => (
            <span
              key={reqItem.label}
              className={cn(
                'inline-flex items-center gap-1',
                reqItem.met ? 'text-emerald-700 font-medium' : 'text-slate-500'
              )}
            >
              <CheckCircle2
                className={cn('h-3.5 w-3.5', reqItem.met ? 'text-emerald-600' : 'text-slate-300')}
                aria-hidden="true"
              />
              <span>{reqItem.label}</span>
            </span>
          ))}
        </div>

        {/* Consent Checkbox */}
        <div className="space-y-1.5 pt-1">
          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              disabled={isSubmitting}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span className="text-xs leading-relaxed text-slate-600">
              I agree to the MediSmart AI <strong>Terms of Service</strong> and{' '}
              <strong>Privacy Policy</strong>, and consent to receiving verification emails for
              account security.
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-xs font-medium text-rose-600">{errors.acceptTerms}</p>
          )}
        </div>

        <Button
          type="submit"
          variant={role === 'doctor' ? 'navy' : 'primary'}
          size="lg"
          isLoading={isSubmitting}
          fullWidth
        >
          {role === 'doctor' ? 'Register as Doctor' : 'Register as Patient'}
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-teal-700 hover:text-teal-800 hover:underline">
          Login
        </Link>
      </div>
    </Card>
  );
}
