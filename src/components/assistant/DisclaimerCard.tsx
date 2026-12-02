import { ShieldAlert } from 'lucide-react';

interface DisclaimerCardProps {
  compact?: boolean;
}

export function DisclaimerCard({ compact = false }: DisclaimerCardProps) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 ${
        compact ? 'px-3.5 py-2.5 text-[11px]' : 'p-4 text-xs'
      } leading-relaxed text-amber-950`}
    >
      <ShieldAlert
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        aria-hidden="true"
      />
      <span>
        MediSmart AI provides general health information for educational purposes only. It
        does not diagnose conditions or replace professional medical advice. If you are
        experiencing a medical emergency, contact emergency services immediately.
      </span>
    </div>
  );
}
