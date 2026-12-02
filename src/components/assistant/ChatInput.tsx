import { type FormEvent, type KeyboardEvent } from 'react';
import { Send } from 'lucide-react';
import { Button } from '../ui/Button';

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isSending: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  isSending,
  disabled = false,
  placeholder = 'Ask a general health question (e.g., explain a term or prepare doctor questions)...',
}: ChatInputProps) {
  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isSending && !disabled && value.trim()) {
      onSubmit();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isSending && !disabled && value.trim()) {
        onSubmit();
      }
    }
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="border-t border-slate-200 bg-white px-4 py-3 sm:px-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={2000}
            disabled={isSending || disabled}
            placeholder={placeholder}
            aria-label="Health question input"
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:opacity-60"
          />
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
            <span>Press Enter to send &bull; Shift+Enter for new line</span>
            <span>{value.length}/2000</span>
          </div>
        </div>
        <Button
          type="submit"
          variant="primary"
          size="md"
          isLoading={isSending}
          disabled={disabled || !value.trim()}
          leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
          className="shrink-0 sm:mb-5"
        >
          Send
        </Button>
      </div>
    </form>
  );
}
