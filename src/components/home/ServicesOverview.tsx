import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SERVICES } from '../../data/mockData';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';
import { ServiceIcon } from '../ui/ServiceIcon';

export function ServicesOverview() {
  return (
    <section className="border-b border-slate-200/80 bg-slate-50/70 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Platform Capabilities"
          title="Everything needed for calmer, clearer care"
          description="Six foundational modules designed to support patients before, during, and after every medical visit."
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => (
            <Card key={service.id} hoverable className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                    <ServiceIcon name={service.iconName} />
                  </div>
                  <span className="text-xs font-medium text-slate-400">{service.category}</span>
                </div>
                <h3 className="mt-5 font-display text-lg font-bold text-slate-900">
                  {service.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {service.shortDescription}
                </p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <Link
                  to={service.actionRoute ?? `/services#${service.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 transition-colors hover:text-teal-800"
                >
                  <span>{service.actionRoute === '/doctors' ? 'Explore Directory' : 'Learn more'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
