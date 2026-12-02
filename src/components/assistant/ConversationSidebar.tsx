import { Lock, Plus } from 'lucide-react';
import type { AiConversationSummary } from '../../services/aiApi';
import { Button } from '../ui/Button';
import { ConversationList } from './ConversationList';

interface ConversationSidebarProps {
  conversations: AiConversationSummary[];
  activeId: string | null;
  isLoading: boolean;
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onNewConversation: () => void;
  onSelect: (id: string) => void;
  onRequestRename: (conv: AiConversationSummary) => void;
  onRequestDelete: (conv: AiConversationSummary) => void;
}

export function ConversationSidebar({
  conversations,
  activeId,
  isLoading,
  page,
  totalPages,
  onPageChange,
  onNewConversation,
  onSelect,
  onRequestRename,
  onRequestDelete,
}: ConversationSidebarProps) {
  return (
    <aside className="flex h-full flex-col justify-between border-r border-slate-200 bg-slate-50/70 p-4">
      <div className="space-y-4">
        <Button
          variant="primary"
          size="sm"
          fullWidth
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={onNewConversation}
        >
          New Conversation
        </Button>

        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Conversation History
          </p>
          <div className="max-h-[380px] overflow-y-auto pr-1">
            <ConversationList
              conversations={conversations}
              activeId={activeId}
              isLoading={isLoading}
              onSelect={onSelect}
              onRequestRename={onRequestRename}
              onRequestDelete={onRequestDelete}
            />
          </div>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs text-slate-500">
            <Button
              variant="ghost"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Prev
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-600">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
        <span>
          Conversations are private to your account, isolated from doctors and admins, and
          never read your medical records automatically.
        </span>
      </div>
    </aside>
  );
}
