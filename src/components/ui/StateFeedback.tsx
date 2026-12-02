import type { ReactNode } from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Button } from './Button';

interface LoadingSpinnerProps {
  label?: string;
  className?: string;
}

export function LoadingSpinner({ label = 'Loading content...', className }: LoadingSpinnerProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center',
        className
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-teal-600" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-slate-700">{label}</p>
    </div>
  );
}

interface CardSkeletonGridProps {
  count?: number;
  columnsClass?: string;
}

export function CardSkeletonGrid({
  count = 6,
  columnsClass = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
}: CardSkeletonGridProps) {
  return (
    <div className={cn('grid gap-6', columnsClass)} aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-lg bg-slate-200" />
            <div className="flex-1 space-y-2.5">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              <div className="h-5 w-24 animate-pulse rounded bg-teal-50" />
            </div>
          </div>
          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="mt-5 flex items-center justify-between">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center',
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="mt-4 font-display text-lg font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">{description}</p>
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" onClick={onAction} className="mt-5">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

interface InlineErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function InlineErrorBanner({
  title = 'Something went wrong',
  message,
  onRetry,
}: InlineErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-rose-900">{title}</p>
          <p className="mt-0.5 text-sm text-rose-700">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0 bg-white">
          Try Again
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load this section',
  message = 'Please try refreshing or check your connection.',
  onRetry,
}: InlineErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 px-6 py-12 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 font-display text-lg font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-5 bg-white">
          Retry
        </Button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div
      className={cn('space-y-3 rounded-xl border border-slate-200 bg-white p-5', className)}
      aria-busy="true"
      aria-label="Loading section"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
          <div className="flex items-center gap-3 flex-1">
            <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-slate-200" />
            <div className="space-y-2 flex-1">
              <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="h-7 w-20 animate-pulse rounded-md bg-slate-100" />
        </div>
      ))}
    </div>
  );
}
