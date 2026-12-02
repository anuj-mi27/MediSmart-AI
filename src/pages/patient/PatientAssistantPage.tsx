import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, RefreshCw, ServerCrash, Sparkles } from 'lucide-react';
import { AIChatHeader } from '../../components/assistant/AIChatHeader';
import { AIChatLayout } from '../../components/assistant/AIChatLayout';
import { ChatInput } from '../../components/assistant/ChatInput';
import { ChatMessage } from '../../components/assistant/ChatMessage';
import { ConversationSidebar } from '../../components/assistant/ConversationSidebar';
import { DisclaimerCard } from '../../components/assistant/DisclaimerCard';
import { SuggestedPrompt } from '../../components/assistant/SuggestedPrompt';
import { TypingIndicator } from '../../components/assistant/TypingIndicator';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '../../components/ui/StateFeedback';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  aiApi,
  type AiChatMessageItem,
  type AiConversationSummary,
  type AiStatusResponse,
} from '../../services/aiApi';

const WELCOME_PROMPTS = [
  'Explain what blood pressure means.',
  'What is the difference between viral and bacterial infections?',
  'How does sleep affect the human body?',
  'What questions should I ask my doctor about my test results?',
  'Explain common medical terminology in simple language.',
];

export function PatientAssistantPage() {
  useDocumentTitle('AI Health Assistant');

  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [convPage, setConvPage] = useState(1);
  const [convTotalPages, setConvTotalPages] = useState(1);
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>('Your AI Health Companion');
  const [messages, setMessages] = useState<AiChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  // Rename & Delete Modals
  const [renameTarget, setRenameTarget] = useState<AiConversationSummary | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AiConversationSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadInitialData = useCallback(async (pageToLoad = convPage) => {
    setLoadingConversations(true);
    try {
      const [statusRes, listRes] = await Promise.all([
        aiApi.getStatus(),
        aiApi.listConversations(pageToLoad, 15),
      ]);
      setStatus(statusRes);
      setConversations(listRes.conversations);
      setConvPage(listRes.pagination.page);
      setConvTotalPages(listRes.pagination.totalPages);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to connect to AI Assistant service.'
      );
    } finally {
      setLoadingConversations(false);
    }
  }, [convPage]);

  useEffect(() => {
    void loadInitialData(convPage);
  }, [loadInitialData, convPage]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSelectConversation = async (id: string) => {
    setMobileHistoryOpen(false);
    setChatError(null);
    setLastFailedPrompt(null);
    setLoadingMessages(true);
    try {
      const res = await aiApi.getConversation(id);
      setActiveConversationId(res.conversation.id);
      setActiveTitle(res.conversation.title);
      setMessages(res.conversation.messages);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to load selected conversation.'
      );
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleStartNewConversation = () => {
    setMobileHistoryOpen(false);
    setActiveConversationId(null);
    setActiveTitle('Your AI Health Companion');
    setMessages([]);
    setChatError(null);
    setLastFailedPrompt(null);
    setInput('');
  };

  const submitPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isSending) return;

    setChatError(null);
    setLastFailedPrompt(null);
    setIsSending(true);
    setInput('');

    // Optimistic pending user bubble
    const tempId = `temp-user-${Date.now()}`;
    const optimisticMsg: AiChatMessageItem = {
      id: tempId,
      conversationId: activeConversationId || 'pending',
      role: 'USER',
      content: clean,
      isEmergencyFlag: false,
      providerUsed: null,
      modelUsed: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await aiApi.sendChat({
        conversationId: activeConversationId ?? undefined,
        message: clean,
      });

      setActiveConversationId(res.conversation.id);
      setActiveTitle(res.conversation.title);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);

      // Refresh sidebar list quietly
      const listRes = await aiApi.listConversations(1, 15);
      setConversations(listRes.conversations);
      setConvPage(listRes.pagination.page);
      setConvTotalPages(listRes.pagination.totalPages);
    } catch (err) {
      // Remove unsaved optimistic bubble and restore text + retry trigger
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setLastFailedPrompt(clean);
      setInput(clean);
      setChatError(
        err instanceof Error ? err.message : 'AI service error. Please retry.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget || renameTitle.trim().length < 2) return;
    setIsRenaming(true);
    try {
      const res = await aiApi.renameConversation(renameTarget.id, renameTitle.trim());
      setConversations((prev) =>
        prev.map((c) => (c.id === res.conversation.id ? res.conversation : c))
      );
      if (activeConversationId === res.conversation.id) {
        setActiveTitle(res.conversation.title);
      }
      setRenameTarget(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to rename conversation.');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await aiApi.deleteConversation(deleteTarget.id);
      if (activeConversationId === deleteTarget.id) {
        handleStartNewConversation();
      }
      setDeleteTarget(null);
      await loadInitialData(1);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <DisclaimerCard compact />

      {status && !status.configured && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <ServerCrash
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <strong>AI Model Provider Not Configured:</strong> General AI answers require{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">AI_PROVIDER</code>,{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">AI_MODEL</code>, and{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">AI_API_KEY</code> on the
            backend server. Deterministic emergency symptom safety guidance remains active.
          </div>
        </div>
      )}

      <AIChatLayout
        mobileHistoryOpen={mobileHistoryOpen}
        onCloseMobileHistory={() => setMobileHistoryOpen(false)}
        sidebar={
          <ConversationSidebar
            conversations={conversations}
            activeId={activeConversationId}
            isLoading={loadingConversations}
            page={convPage}
            totalPages={convTotalPages}
            onPageChange={setConvPage}
            onNewConversation={handleStartNewConversation}
            onSelect={(id) => void handleSelectConversation(id)}
            onRequestRename={(conv) => {
              setRenameTarget(conv);
              setRenameTitle(conv.title);
            }}
            onRequestDelete={(conv) => setDeleteTarget(conv)}
          />
        }
      >
        <AIChatHeader
          title={activeTitle}
          providerConfigured={Boolean(status?.configured)}
          providerName={status?.provider}
          hasMessages={messages.length > 0}
          onNewConversation={handleStartNewConversation}
          onClearActive={handleStartNewConversation}
          onToggleMobileHistory={() => setMobileHistoryOpen(true)}
        />

        {/* Chat Viewport */}
        <div className="flex-1 overflow-y-auto bg-slate-50/40 p-4 sm:p-6">
          {loadingMessages ? (
            <LoadingSkeleton rows={4} />
          ) : messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-teal-700">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-navy-900">
                Your AI Health Companion
              </h2>
              <p className="mt-1.5 max-w-lg text-sm text-slate-600">
                Understand health information better with a helpful AI assistant.
              </p>

              <div className="mt-6 w-full text-left">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Example Questions
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {WELCOME_PROMPTS.map((prompt) => (
                    <SuggestedPrompt
                      key={prompt}
                      prompt={prompt}
                      disabled={isSending}
                      onSelect={(p) => void submitPrompt(p)}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-6 w-full text-left">
                <DisclaimerCard />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} />
              ))}
              {isSending && <TypingIndicator />}
              <div ref={messagesEndRef} />
            </div>
          )}

          {chatError && (
            <div className="mt-4">
              {lastFailedPrompt ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <span className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{chatError}</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => void submitPrompt(lastFailedPrompt)}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <ErrorState
                  title="Assistant Notice"
                  message={chatError}
                  onRetry={() => void loadInitialData(convPage)}
                />
              )}
            </div>
          )}
        </div>

        <ChatInput
          value={input}
          onChange={setInput}
          onSubmit={() => void submitPrompt(input)}
          isSending={isSending}
        />
      </AIChatLayout>

      {/* Rename Modal */}
      <Modal
        isOpen={Boolean(renameTarget)}
        onClose={() => !isRenaming && setRenameTarget(null)}
        title="Rename Conversation"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <Input
            label="Conversation Title"
            id="ai-rename-input"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={renameTitle}
            onChange={(e) => setRenameTitle(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isRenaming}
              onClick={() => setRenameTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isRenaming}>
              Save Title
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Delete Conversation"
        subtitle={deleteTarget?.title}
      >
        <div className="space-y-4 text-sm text-slate-600">
          <p>
            Are you sure you want to delete this private health conversation and all its
            messages? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeleting}
              onClick={() => void handleDeleteConfirm()}
            >
              Delete Conversation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
