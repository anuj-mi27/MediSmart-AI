import { Check } from 'lucide-react';
import { WHY_CHOOSE_FEATURES } from '../../data/mockData';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/SectionHeader';

export function WhyChooseSection() {
  return (
    <section className="border-b border-slate-200/80 bg-navy-900 py-16 text-white sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionHeader
              align="left"
              eyebrow="Why MediSmart AI"
              title="Built for clinical trust, not visual clutter"
              className="[&_h2]:text-white [&_p]:text-slate-300"
            />
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Healthcare software should feel calm, legible, and dependable. Every component in
              MediSmart AI prioritizes readable medical context for patients and structured efficiency
              for clinicians.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button variant="primary" to="/about">
                Read Our Mission
              </Button>
              <Button
                variant="outline"
                to="/services"
                className="border-slate-700 bg-navy-800 text-white hover:border-slate-600 hover:bg-navy-700 hover:text-white"
              >
                Explore Services
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
            {WHY_CHOOSE_FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-xl border border-slate-800 bg-navy-800/80 p-6"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-teal-500/30 bg-teal-500/15 text-teal-300">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-white">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
