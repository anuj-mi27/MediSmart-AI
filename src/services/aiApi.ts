import { apiRequest } from './apiClient';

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

function aiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    includeCsrf?: boolean;
  } = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    fallbackErrorMessage: 'Unable to process AI assistant request.',
  });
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
