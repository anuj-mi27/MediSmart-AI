import { Sparkles } from 'lucide-react';

export function TypingIndicator() {
  return (
    <div className="flex items-start gap-3" role="status" aria-label="Assistant is responding">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-teal-600" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500 [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-teal-400 [animation-delay:300ms]" />
          <span className="ml-1.5 text-xs font-medium text-slate-500">
            Generating health education response...
          </span>
        </span>
      </div>
    </div>
  );
}
