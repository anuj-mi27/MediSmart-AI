import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../assets/BrandLogo';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Top minimal bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
            <BrandLogo variant="dark" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-xl">
          <Outlet />
          <div className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
            <span>
              MediSmart AI Security — HttpOnly server-managed sessions &amp; Argon2id credential
              protection.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
