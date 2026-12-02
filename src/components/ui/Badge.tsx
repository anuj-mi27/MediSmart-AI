import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

type BadgeVariant = 'teal' | 'navy' | 'emerald' | 'neutral' | 'amber';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  teal: 'bg-teal-50 text-teal-800 border-teal-200/80',
  navy: 'bg-slate-100 text-navy-900 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  neutral: 'bg-slate-50 text-slate-600 border-slate-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
};

export function Badge({ variant = 'teal', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium',
        BADGE_STYLES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
