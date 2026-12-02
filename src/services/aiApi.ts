import { ApiRequestError } from './authApi';

export interface AiStatusResponse {
  configured: boolean;
  provider: 'gemini' | 'openai' | 'anthropic';
  model: string;
  contextMemoryMessages: number;
  privacyPolicy: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatMessageItem {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  isEmergencyFlag: boolean;
  providerUsed: string | null;
  modelUsed: string | null;
  createdAt: string;
}

export interface AiConversationDetail extends AiConversationSummary {
  messages: AiChatMessageItem[];
}

function readCsrfCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)medismart_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function aiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.includeCsrf) {
    const csrf = readCsrfCookie();
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : {};
  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      data.error?.message || 'Unable to process AI assistant request.',
      data.error?.code || 'AI_REQUEST_FAILED',
      data.error?.details
    );
  }
  return data as T;
}

export const aiApi = {
  getStatus(): Promise<AiStatusResponse> {
    return aiFetch('/api/ai/status');
  },

  listConversations(
    page = 1,
    limit = 15
  ): Promise<{
    conversations: AiConversationSummary[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    return aiFetch(`/api/ai/conversations?${qs.toString()}`);
  },

  createConversation(
    title?: string
  ): Promise<{ conversation: AiConversationDetail }> {
    return aiFetch('/api/ai/conversations', {
      method: 'POST',
      includeCsrf: true,
      body: title ? { title } : {},
    });
  },

  getConversation(id: string): Promise<{ conversation: AiConversationDetail }> {
    return aiFetch(`/api/ai/conversations/${encodeURIComponent(id)}`);
  },

  renameConversation(
    id: string,
    title: string
  ): Promise<{ conversation: AiConversationSummary }> {
    return aiFetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      includeCsrf: true,
      body: { title },
    });
  },

  deleteConversation(
    id: string
  ): Promise<{ deletedConversationId: string; message: string }> {
    return aiFetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      includeCsrf: true,
    });
  },

  sendChat(payload: {
    conversationId?: string;
    message: string;
  }): Promise<{
    conversation: AiConversationSummary;
    userMessage: AiChatMessageItem;
    assistantMessage: AiChatMessageItem;
    emergencyTriggered: boolean;
  }> {
    return aiFetch('/api/ai/chat', {
      method: 'POST',
      includeCsrf: true,
      body: payload,
    });
  },
};
