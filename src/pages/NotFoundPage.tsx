import { ArrowLeft, FileQuestion, Search } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <section className="flex min-h-[70vh] items-center bg-slate-50/70 py-16">
      <div className="mx-auto max-w-xl px-4 sm:px-6">
        <Card padding="lg" className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
            <FileQuestion className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="neutral" className="mt-5">
            Error 404
          </Badge>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900">Page not found</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            The page you are looking for may have moved or does not exist in MediSmart AI Phase 1.
          </p>

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              variant="primary"
              to="/"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Home
            </Button>
            <Button
              variant="outline"
              to="/doctors"
              leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            >
              Explore Doctors
            </Button>
          </div>
        </Card>
      </div>
    </section>
  );
}
