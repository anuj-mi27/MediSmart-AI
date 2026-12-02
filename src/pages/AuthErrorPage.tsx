import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const REASON_MESSAGES: Record<string, { title: string; description: string }> = {
  forbidden: {
    title: 'Access restricted',
    description: 'Your current account role does not have permission to view that section.',
  },
  expired: {
    title: 'Verification link expired',
    description: 'Your verification or reset link has expired. Please request a fresh link.',
  },
  session_expired: {
    title: 'Session expired',
    description: 'Your secure session has ended. Please sign in again to continue.',
  },
};

export function AuthErrorPage() {
  useDocumentTitle('Authentication Error');
  const [searchParams] = useSearchParams();
  const reason = searchParams.get('reason') ?? '';
  const customMessage = searchParams.get('message');

  const preset = REASON_MESSAGES[reason];

  return (
    <Card padding="lg" className="text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <Badge variant="amber" className="mt-4">
        Authentication Notice
      </Badge>
      <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
        {preset?.title ?? 'Authentication could not be completed'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {customMessage ||
          preset?.description ||
          'We were unable to verify your authentication request. Please sign in again or request a new verification link.'}
      </p>

      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <Button
          variant="primary"
          to="/login"
          leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
        >
          Back to Login
        </Button>
        <Button
          variant="outline"
          to="/verify-pending"
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        >
          Verification Help
        </Button>
      </div>
    </Card>
  );
}
