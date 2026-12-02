import { History, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface AIChatHeaderProps {
  title: string;
  providerConfigured: boolean;
  providerName?: string;
  hasMessages: boolean;
  onNewConversation: () => void;
  onClearActive: () => void;
  onToggleMobileHistory: () => void;
}

export function AIChatHeader({
  title,
  providerConfigured,
  providerName,
  hasMessages,
  onNewConversation,
  onClearActive,
  onToggleMobileHistory,
}: AIChatHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-base font-bold text-slate-900">
              {title}
            </h1>
            <Badge variant={providerConfigured ? 'emerald' : 'amber'}>
              {providerConfigured
                ? `Live AI (${providerName?.toUpperCase() || 'ACTIVE'})`
                : 'Provider Not Configured'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Educational health guidance &amp; doctor visit preparation
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onToggleMobileHistory}
          className="lg:hidden"
          leftIcon={<History className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          History
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onNewConversation}
          leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          New Chat
        </Button>
        {hasMessages && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearActive}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Clear View
          </Button>
        )}
      </div>
    </header>
  );
}
