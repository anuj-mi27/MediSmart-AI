import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { HeroHealthcareVisual } from '../../assets/HeroHealthcareVisual';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200/80 bg-white">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Copy column */}
          <div className="lg:col-span-6">
            <Badge variant="teal" className="mb-5">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Modern Healthcare SaaS · Phase 1 Preview</span>
            </Badge>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[54px] lg:leading-[1.1]">
              Healthcare, Made Smarter.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Your health journey, simplified with intelligent healthcare tools, trusted
              professionals, and secure digital health management.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                variant="primary"
                size="lg"
                to="/register"
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Get Started
              </Button>
              <Button variant="outline" size="lg" to="/doctors">
                Explore Doctors
              </Button>
            </div>

            {/* Clean trust indicators */}
            <div className="mt-10 grid grid-cols-1 gap-3 border-t border-slate-200 pt-6 sm:grid-cols-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <span>Patient &amp; Doctor Portals</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <span>Structured Health Records</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <span>Plain-Language Insights</span>
              </div>
            </div>
          </div>

          {/* Visual + floating preview cards column */}
          <div className="lg:col-span-6 lg:pl-4">
            <HeroHealthcareVisual />
          </div>
        </div>
      </div>
    </section>
  );
}
