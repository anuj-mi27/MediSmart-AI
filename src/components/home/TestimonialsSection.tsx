import { Quote } from 'lucide-react';
import { SAMPLE_TESTIMONIALS } from '../../data/mockData';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

export function TestimonialsSection() {
  return (
    <section className="border-b border-slate-200/80 bg-white py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Sample Feedback"
          title="Designed around real patient and clinician needs"
          description="Fictional sample perspectives illustrating the core experience MediSmart AI is being built to deliver."
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {SAMPLE_TESTIMONIALS.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between bg-slate-50/40">
              <div>
                <div className="flex items-center justify-between">
                  <Quote className="h-5 w-5 text-teal-600" aria-hidden="true" />
                  <Badge variant="neutral">Sample Quote</Badge>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-slate-700">“{item.quote}”</p>
              </div>
              <div className="mt-6 border-t border-slate-200/80 pt-4">
                <p className="text-sm font-semibold text-slate-900">{item.author}</p>
                <p className="text-xs text-slate-500">
                  {item.role} · {item.context}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
