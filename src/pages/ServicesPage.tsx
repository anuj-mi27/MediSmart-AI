import { useState } from 'react';
import { ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { ServiceIcon } from '../components/ui/ServiceIcon';
import { SERVICES } from '../data/mockData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { ServiceItem } from '../types';

export function ServicesPage() {
  useDocumentTitle('Services');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);

  return (
    <div>
      {/* Header */}
      <section className="border-b border-slate-200 bg-slate-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge variant="teal" className="mb-4">
              Healthcare Modules
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Intelligent services built around real care journeys.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              Explore the six core modules of MediSmart AI. In Phase 1, each module presents its
              structured workflow and upcoming Phase 2 capabilities.
            </p>
          </div>
        </div>
      </section>

      {/* Services Grid */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((service) => (
              <Card
                key={service.id}
                id={service.id}
                hoverable
                className="flex scroll-mt-24 flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                      <ServiceIcon name={service.iconName} className="h-5 w-5" />
                    </div>
                    <Badge variant="neutral">{service.category}</Badge>
                  </div>

                  <h2 className="mt-5 font-display text-xl font-bold text-slate-900">
                    {service.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {service.fullDescription}
                  </p>

                  <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                    {service.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-slate-600">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex items-center gap-2.5 border-t border-slate-100 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedService(service)}
                    className="flex-1"
                  >
                    Preview Module
                  </Button>
                  {service.actionRoute && (
                    <Button
                      variant="primary"
                      size="sm"
                      to={service.actionRoute}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Open
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-slate-200 bg-slate-50/70 py-14">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Ready to explore the doctor directory or register?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Test our patient and clinician onboarding flows or browse sample specialist profiles.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" to="/doctors">
              Find Doctors
            </Button>
            <Button variant="primary" to="/register">
              Get Started
            </Button>
          </div>
        </div>
      </section>

      {/* Service Preview Modal */}
      <Modal
        isOpen={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService?.title ?? ''}
        subtitle={selectedService ? `${selectedService.category} Module · Phase 1 Overview` : ''}
      >
        {selectedService && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-slate-700">
              {selectedService.fullDescription}
            </p>
            <div>
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500">
                Planned Capabilities
              </h4>
              <ul className="mt-2.5 space-y-2">
                {selectedService.highlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-2 text-sm text-slate-700">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                      aria-hidden="true"
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <p>{selectedService.phaseTwoNote}</p>
            </div>
            <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
              <Button variant="outline" onClick={() => setSelectedService(null)}>
                Close
              </Button>
              {selectedService.actionRoute ? (
                <Button variant="primary" to={selectedService.actionRoute}>
                  Go to {selectedService.title}
                </Button>
              ) : (
                <Button variant="primary" to="/register">
                  Join Phase 2 Waitlist UI
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
