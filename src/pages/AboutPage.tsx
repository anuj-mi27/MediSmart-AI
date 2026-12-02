import { Compass, Eye, Layers, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { PLACEHOLDER_TEAM } from '../data/mockData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function AboutPage() {
  useDocumentTitle('About MediSmart AI');

  return (
    <div>
      {/* Page intro */}
      <section className="border-b border-slate-200 bg-slate-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge variant="teal" className="mb-4">
              About MediSmart AI
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Bringing calm structure to modern digital healthcare.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              MediSmart AI is an intelligent healthcare SaaS platform designed to connect patients,
              doctors, and clinical administrators inside one coherent, trustworthy workspace.
            </p>
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="border-b border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card className="p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-slate-900">Our Mission</h2>
              <p className="mt-3 text-base leading-relaxed text-slate-600">
                To remove friction from every stage of the healthcare journey—helping patients
                understand their health information clearly while giving clinicians structured,
                high-signal context before each appointment.
              </p>
            </Card>

            <Card className="p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-navy-900">
                <Eye className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-slate-900">Our Vision</h2>
              <p className="mt-3 text-base leading-relaxed text-slate-600">
                A connected healthcare ecosystem where preventive insights, medical records, and
                specialist collaboration operate seamlessly—guided by human clinicians and supported
                by responsible intelligence.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Platform Introduction */}
      <section className="border-b border-slate-200 bg-slate-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SectionHeader
                align="left"
                eyebrow="Platform Introduction"
                title="Built in deliberate phases for reliability"
                description="MediSmart AI is architected from the ground up to serve three distinct roles—patients, doctors, and administrators—with clear boundaries and clean workflows."
              />
              <div className="mt-8 flex flex-wrap gap-3">
                <Button variant="primary" to="/services">
                  Explore Services
                </Button>
                <Button variant="outline" to="/register">
                  Preview Registration
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
              <Card>
                <Layers className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  Phase 1: Frontend Foundation
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Public product experience, reusable design system, responsive navigation, doctor
                  discovery UI, and multi-role registration interfaces.
                </p>
              </Card>
              <Card>
                <ShieldCheck className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  Phase 2: Live Platform &amp; AI
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Secure authentication, patient &amp; clinician dashboards, live appointment
                  scheduling, encrypted records, and interactive AI assistance.
                </p>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Team Section with placeholder content */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <SectionHeader
              align="left"
              eyebrow="Leadership Team (Placeholder)"
              title="People behind the platform concept"
              description="Sample placeholder leadership profiles illustrating the multidisciplinary roles across clinical strategy, engineering, and design."
            />
            <Badge variant="neutral" className="shrink-0">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Placeholder Profiles</span>
            </Badge>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PLACEHOLDER_TEAM.map((member) => (
              <Card key={member.id} hoverable>
                <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 font-display text-sm font-bold text-teal-800">
                  {member.initials}
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-slate-900">{member.name}</h3>
                <p className="mt-0.5 text-xs font-semibold text-teal-700">{member.role}</p>
                <p className="mt-1 text-xs text-slate-400">{member.department}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{member.bio}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
