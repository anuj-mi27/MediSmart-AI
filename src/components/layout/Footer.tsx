import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../assets/BrandLogo';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand summary */}
          <div className="lg:col-span-4">
            <Link to="/" className="inline-block">
              <BrandLogo variant="light" />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              A calm, modern digital healthcare platform built to unify patient health management,
              doctor discovery, and clinical workflows.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-md border border-teal-500/25 bg-teal-500/10 px-3 py-1.5 text-xs font-medium text-teal-200">
              <ShieldCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
              <span>Phase 1 Frontend Preview · Sample Data Only</span>
            </div>
          </div>

          {/* Platform Links */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/" className="text-slate-400 transition-colors hover:text-teal-300">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/services" className="text-slate-400 transition-colors hover:text-teal-300">
                  Services
                </Link>
              </li>
              <li>
                <Link to="/doctors" className="text-slate-400 transition-colors hover:text-teal-300">
                  Find Doctors
                </Link>
              </li>
              <li>
                <Link
                  to="/#how-it-works"
                  className="text-slate-400 transition-colors hover:text-teal-300"
                >
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          {/* Company Links */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Company</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/about" className="text-slate-400 transition-colors hover:text-teal-300">
                  About MediSmart AI
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-slate-400 transition-colors hover:text-teal-300">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/error" className="text-slate-400 transition-colors hover:text-teal-300">
                  System Status &amp; Error UI
                </Link>
              </li>
            </ul>
          </div>

          {/* Access Links */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Account Access
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/login" className="text-slate-400 transition-colors hover:text-teal-300">
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  to="/register?role=patient"
                  className="text-slate-400 transition-colors hover:text-teal-300"
                >
                  Register as Patient
                </Link>
              </li>
              <li>
                <Link
                  to="/register?role=doctor"
                  className="text-slate-400 transition-colors hover:text-teal-300"
                >
                  Register as Doctor
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-800 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} MediSmart AI. Phase 1 Frontend Prototype.</p>
          <p className="text-slate-500">
            Not a medical device. Sample clinician profiles &amp; UI previews do not constitute
            medical advice.
          </p>
        </div>
      </div>
    </footer>
  );
}
