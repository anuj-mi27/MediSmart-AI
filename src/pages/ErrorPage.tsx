import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

interface ErrorPageProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorPage({
  title = 'Unexpected application error',
  message = 'Something interrupted this view. Please refresh the page or return to the MediSmart AI home screen.',
  onRetry,
}: ErrorPageProps) {
  useDocumentTitle('Error');

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <section className="flex min-h-[70vh] items-center bg-slate-50/70 py-16">
      <div className="mx-auto max-w-xl px-4 sm:px-6">
        <Card padding="lg" className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="amber" className="mt-5">
            General Error UI
          </Badge>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{message}</p>

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              variant="primary"
              onClick={handleRetry}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Reload View
            </Button>
            <Button
              variant="outline"
              to="/"
              leftIcon={<Home className="h-4 w-4" aria-hidden="true" />}
            >
              Return Home
            </Button>
          </div>
        </Card>
      </div>
    </section>
  );
}
