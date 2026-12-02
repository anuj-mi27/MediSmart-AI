import { MessageSquare, Pencil, Trash2 } from 'lucide-react';
import type { AiConversationSummary } from '../../services/aiApi';
import { cn } from '../../utils/cn';
import { EmptyState, LoadingSkeleton } from '../ui/StateFeedback';

interface ConversationListProps {
  conversations: AiConversationSummary[];
  activeId: string | null;
  isLoading: boolean;
  onSelect: (conversationId: string) => void;
  onRequestRename: (conversation: AiConversationSummary) => void;
  onRequestDelete: (conversation: AiConversationSummary) => void;
}

export function ConversationList({
  conversations,
  activeId,
  isLoading,
  onSelect,
  onRequestRename,
  onRequestDelete,
}: ConversationListProps) {
  if (isLoading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
        title="No saved conversations"
        description="Start asking a health education question to begin a private conversation."
      />
    );
  }

  return (
    <div className="space-y-1.5">
      {conversations.map((conv) => {
        const active = conv.id === activeId;
        return (
          <div
            key={conv.id}
            className={cn(
              'group flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
              active
                ? 'border-teal-300 bg-teal-50 text-teal-950'
                : 'border-transparent bg-white text-slate-700 hover:border-slate-200 hover:bg-slate-50'
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(conv.id)}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <p className="truncate text-xs font-semibold">{conv.title}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'} &bull;{' '}
                {new Date(conv.updatedAt).toLocaleDateString()}
              </p>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 opacity-90 sm:opacity-70 sm:group-hover:opacity-100">
              <button
                type="button"
                onClick={() => onRequestRename(conv)}
                aria-label={`Rename conversation ${conv.title}`}
                title="Rename"
                className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRequestDelete(conv)}
                aria-label={`Delete conversation ${conv.title}`}
                title="Delete"
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
