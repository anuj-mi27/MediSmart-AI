import { HOW_IT_WORKS_STEPS } from '../../data/mockData';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-b border-slate-200/80 bg-white py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="How It Works"
          title="Three structured steps from intake to follow-up"
          description="MediSmart AI connects preparation, specialist access, and longitudinal care tracking in a single workflow."
        />

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <Card key={item.step} className="relative bg-slate-50/50">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 items-center rounded-md border border-teal-200 bg-teal-50 px-3 font-display text-sm font-bold text-teal-800">
                  Step {item.step}
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-slate-900">{item.title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
