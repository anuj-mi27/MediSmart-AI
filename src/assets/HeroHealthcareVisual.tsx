import { Calendar, FileText, Sparkles, Activity, CheckCircle2, Clock } from 'lucide-react';

export function HeroHealthcareVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] lg:max-w-none">
      {/* Subtle architectural frame */}
      <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
        {/* Main clinical workspace preview */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)]">
          {/* Top clinical bar */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-navy-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
              <span className="text-xs font-medium tracking-wide text-slate-200">
                Patient Care Workspace · Sample Preview
              </span>
            </div>
            <span className="rounded border border-teal-400/30 bg-teal-500/15 px-2 py-0.5 text-[11px] font-medium text-teal-200">
              Phase 1 UI
            </span>
          </div>

          {/* Core illustration & structured metrics */}
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Care Readiness Overview
                </p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">
                  Unified Health Timeline
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>

            {/* Clean custom SVG health trend & structured rows */}
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-700">Preventive Wellness Continuity</span>
                <span className="font-medium text-emerald-700">On Track (Sample)</span>
              </div>
              <svg
                viewBox="0 0 360 88"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="mt-3 h-20 w-full"
                aria-label="Sample clinical continuity trend chart"
              >
                <line x1="0" y1="20" x2="360" y2="20" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="0" y1="48" x2="360" y2="48" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="0" y1="76" x2="360" y2="76" stroke="#E2E8F0" strokeDasharray="3 3" />
                <path
                  d="M12 62 C 58 58, 86 42, 128 45 C 168 48, 200 28, 244 30 C 288 32, 316 18, 348 16"
                  stroke="#0D9488"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="128" cy="45" r="4" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.5" />
                <circle cx="244" cy="30" r="4" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.5" />
                <circle cx="348" cy="16" r="4.5" fill="#0D9488" />
              </svg>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>Intake</span>
                <span>Lab Review</span>
                <span>Specialist Visit</span>
                <span>Follow-up</span>
              </div>
            </div>

            {/* Secondary inline summary row */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-medium text-slate-500">Active Care Plan</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">Annual Preventive Panel</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-medium text-slate-500">Clinician Access</p>
                <p className="mt-1 text-sm font-semibold text-teal-700">6 Specialties Ready</p>
              </div>
            </div>
          </div>
        </div>

        {/* Floating UI Preview Cards: Upcoming Appointment, AI Assistant, Medical Records */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:mt-0">
          {/* Card 1: Upcoming Appointment */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_8px_20px_rgba(15,23,42,0.08)] lg:absolute lg:-left-6 lg:top-10 lg:w-56">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                <Calendar className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Upcoming Appointment
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-900">Dr. Elena Rostova</p>
            <p className="text-xs text-slate-500">Cardiology · Sample</p>
            <div className="mt-2.5 flex items-center gap-1.5 rounded bg-teal-50 px-2 py-1 text-[11px] font-medium text-teal-800">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Thu, 10:30 AM · Video</span>
            </div>
          </div>

          {/* Card 2: AI Assistant */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_8px_20px_rgba(15,23,42,0.08)] lg:absolute lg:-right-5 lg:top-24 lg:w-58">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                AI Assistant
              </span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                Preview
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              “Prepared 3 pre-visit questions based on your recent lipid panel summary.”
            </p>
          </div>

          {/* Card 3: Medical Records */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_8px_20px_rgba(15,23,42,0.08)] lg:absolute lg:-bottom-5 lg:left-6 lg:w-64">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                <FileText className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Medical Records
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">CBC &amp; Metabolic Panel</span>
              <span className="text-slate-400">Sample</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Organized &amp; ready to share</p>
          </div>
        </div>
      </div>
    </div>
  );
}
