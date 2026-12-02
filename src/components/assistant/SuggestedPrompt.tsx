import { ArrowUpRight } from 'lucide-react';

interface SuggestedPromptProps {
  prompt: string;
  disabled?: boolean;
  onSelect: (prompt: string) => void;
}

export function SuggestedPrompt({
  prompt,
  disabled = false,
  onSelect,
}: SuggestedPromptProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(prompt)}
      className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-900 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
    >
      <span>{prompt}</span>
      <ArrowUpRight
        className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600"
        aria-hidden="true"
      />
    </button>
  );
}
