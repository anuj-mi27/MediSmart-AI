import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { Card } from '../ui/Card';

interface DashboardSummaryCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: ReactNode;
  to?: string;
  tone?: 'teal' | 'navy' | 'emerald' | 'slate';
}

const ICON_TONES = {
  teal: 'border-teal-200 bg-teal-50 text-teal-700',
  navy: 'border-slate-200 bg-slate-100 text-navy-900',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  slate: 'border-slate-200 bg-slate-50 text-slate-700',
};

export function DashboardSummaryCard({
  title,
  value,
  subtitle,
  icon,
  to,
  tone = 'teal',
}: DashboardSummaryCardProps) {
  const cardContent = (
    <Card hoverable={Boolean(to)} padding="md" className="h-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{title}</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </div>
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
            ICON_TONES[tone]
          )}
        >
          {icon}
        </div>
      </div>
    </Card>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
}
