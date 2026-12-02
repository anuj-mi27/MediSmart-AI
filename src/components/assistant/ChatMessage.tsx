import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ShieldAlert, Sparkles, User } from 'lucide-react';
import type { AiChatMessageItem } from '../../services/aiApi';
import { cn } from '../../utils/cn';

interface ChatMessageProps {
  message: AiChatMessageItem;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'USER';
  const timeText = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={cn('flex items-start gap-3', isUser ? 'flex-row-reverse' : '')}>
      <div
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
          isUser
            ? 'border-navy-900 bg-navy-900 text-white'
            : message.isEmergencyFlag
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-teal-200 bg-teal-50 text-teal-700'
        )}
      >
        {isUser ? (
          <User className="h-4 w-4" aria-hidden="true" />
        ) : message.isEmergencyFlag ? (
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        )}
      </div>

      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%]',
          isUser
            ? 'bg-navy-900 text-white'
            : message.isEmergencyFlag
              ? 'border-2 border-rose-300 bg-rose-50/90 text-rose-950'
              : 'border border-slate-200 bg-white text-slate-800 shadow-xs'
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="space-y-2.5 text-sm leading-relaxed">
            <Markdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ children }) => (
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {children}
                  </h3>
                ),
                h2: ({ children }) => (
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {children}
                  </h4>
                ),
                h3: ({ children }) => (
                  <h5 className="font-display text-sm font-bold text-slate-900">
                    {children}
                  </h5>
                ),
                p: ({ children }) => <p className="leading-relaxed">{children}</p>,
                ul: ({ children }) => (
                  <ul className="list-disc space-y-1 pl-5">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal space-y-1 pl-5">{children}</ol>
                ),
                li: ({ children }) => <li>{children}</li>,
                table: ({ children }) => (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      {children}
                    </table>
                  </div>
                ),
                thead: ({ children }) => (
                  <thead className="bg-slate-50 font-semibold text-slate-700">
                    {children}
                  </thead>
                ),
                th: ({ children }) => <th className="px-3 py-2 text-left">{children}</th>,
                td: ({ children }) => (
                  <td className="border-t border-slate-100 px-3 py-2">{children}</td>
                ),
                strong: ({ children }) => (
                  <strong className="font-semibold text-slate-900">{children}</strong>
                ),
              }}
            >
              {message.content}
            </Markdown>

            {!message.isEmergencyFlag && (
              <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-400">
                Educational information only — not a medical diagnosis or prescription.
              </p>
            )}
          </div>
        )}

        <div
          className={cn(
            'mt-1.5 flex items-center justify-between gap-2 text-[10px]',
            isUser ? 'text-slate-300' : 'text-slate-400'
          )}
        >
          <span>{timeText}</span>
          {!isUser && message.providerUsed && !message.isEmergencyFlag && (
            <span className="uppercase">{message.providerUsed}</span>
          )}
        </div>
      </div>
    </div>
  );
}
