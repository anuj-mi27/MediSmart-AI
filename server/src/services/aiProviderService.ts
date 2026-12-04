import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';

export type SupportedAIProvider = 'gemini' | 'openai' | 'anthropic';

export interface AIProviderMessage {
  role: 'user' | 'assistant';
  content: string;
  inlineData?: {
    mimeType: string;
    dataBase64: string;
  };
}

export interface AIGenerateRequest {
  systemPrompt: string;
  messages: AIProviderMessage[];
  maxOutputTokens?: number;
  timeoutMs?: number;
  temperature?: number;
  responseMimeType?: 'application/json' | 'text/plain';
}

export interface AIGenerateResult {
  content: string;
  provider: SupportedAIProvider;
  model: string;
}

export interface AIProviderStatus {
  configured: boolean;
  provider: SupportedAIProvider;
  model: string;
}

export function getAIProviderStatus(): AIProviderStatus {
  const apiKey = env.AI_API_KEY?.trim() || '';
  return {
    configured: apiKey.length > 0,
    provider: env.AI_PROVIDER,
    model: resolveProviderModel(env.AI_PROVIDER, env.AI_MODEL),
  };
}

const OBSOLETE_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

function resolveProviderModel(provider: SupportedAIProvider, rawModel?: string): string {
  const cleaned = (rawModel ?? '').trim().replace(/^models\//i, '');
  if (!cleaned) {
    return defaultModelForProvider(provider);
  }
  if (provider === 'gemini' && OBSOLETE_GEMINI_MODELS.has(cleaned)) {
    return 'gemini-3.5-flash-lite';
  }
  return cleaned;
}

function defaultModelForProvider(provider: SupportedAIProvider): string {
  switch (provider) {
    case 'openai':
      return 'gpt-4o-mini';
    case 'anthropic':
      return 'claude-3-5-haiku-latest';
    case 'gemini':
    default:
      return 'gemini-3.5-flash-lite';
  }
}

function sanitizeProviderBodySnippet(bodyText: string): string {
  return bodyText
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function mapProviderHttpError(
  status: number,
  bodyText: string,
  meta?: { provider: SupportedAIProvider; model: string }
): AppError {
  if (env.NODE_ENV !== 'test') {
    console.error('[ai-provider-error]', {
      provider: meta?.provider,
      model: meta?.model,
      status,
      detail: sanitizeProviderBodySnippet(bodyText),
    });
  }

  if (
    status === 429 ||
    /quota|billing|resource_exhausted|rate[_\s]?limit|credit/i.test(bodyText)
  ) {
    return new AppError(
      429,
      'The AI service is currently experiencing high demand or quota limits. Please wait a moment and try again.',
      'AI_RATE_LIMITED'
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    /api[_\s]?key[_\s]?(invalid|not valid)|invalid.*api[_\s]?key|permission_denied|unauthorized/i.test(
      bodyText
    )
  ) {
    return new AppError(
      503,
      'AI provider authentication failed. Please verify the server AI_API_KEY configuration.',
      'AI_PROVIDER_AUTH_ERROR'
    );
  }
  if (
    status === 404 ||
    /not[_\s]?found|is not supported for generateContent|model.*not found|does not exist/i.test(
      bodyText
    )
  ) {
    return new AppError(
      502,
      'The configured AI model is unavailable for this provider. Please verify AI_MODEL and AI_PROVIDER in server configuration.',
      'AI_MODEL_NOT_FOUND'
    );
  }
  if (status === 400 && /token|length|context/i.test(bodyText)) {
    return new AppError(
      400,
      'This conversation exceeded the model context limit. Please start a new conversation.',
      'AI_TOKEN_LIMIT_EXCEEDED'
    );
  }
  if (status >= 500) {
    return new AppError(
      503,
      'The external AI service is temporarily unavailable. Please retry shortly.',
      'AI_PROVIDER_UNAVAILABLE'
    );
  }
  return new AppError(
    502,
    'Unable to generate an AI response at this time. Please retry.',
    'AI_PROVIDER_ERROR'
  );
}

function normalizeFetchException(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (
    err instanceof Error &&
    (err.name === 'TimeoutError' ||
      err.name === 'AbortError' ||
      /aborted|timeout/i.test(err.message))
  ) {
    return new AppError(
      504,
      'The AI provider request timed out. Please retry your question.',
      'AI_PROVIDER_TIMEOUT'
    );
  }
  return new AppError(
    503,
    'Unable to reach the configured AI service. Please try again later.',
    'AI_PROVIDER_UNAVAILABLE'
  );
}

async function callGeminiProvider(params: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  request: AIGenerateRequest;
}): Promise<AIGenerateResult> {
  const root = (
    params.baseUrl?.trim() || 'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/+$/, '');
  const cleanModel = params.model.trim().replace(/^models\//i, '');
  const url = `${root}/models/${encodeURIComponent(cleanModel)}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    signal: AbortSignal.timeout(params.request.timeoutMs ?? env.AI_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.request.systemPrompt }],
      },
      contents: params.request.messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [
          { text: m.content },
          ...(m.inlineData
            ? [{ inlineData: { mimeType: m.inlineData.mimeType, data: m.inlineData.dataBase64 } }]
            : []),
        ],
      })),
      generationConfig: {
        temperature: params.request.temperature ?? 0.35,
        maxOutputTokens: params.request.maxOutputTokens ?? env.AI_MAX_OUTPUT_TOKENS,
        ...(cleanModel.startsWith('gemini-2.5-flash') && !params.request.responseMimeType
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : {}),
        ...(params.request.responseMimeType
          ? { responseMimeType: params.request.responseMimeType }
          : {}),
      },
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw mapProviderHttpError(response.status, text, {
      provider: 'gemini',
      model: cleanModel,
    });
  }

  const data = (await response.json().catch(() => null)) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  const first = data?.candidates?.[0];
  const text = first?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    if (first?.finishReason === 'SAFETY') {
      throw new AppError(
        400,
        'The AI model declined to answer this prompt for safety reasons. Please rephrase or consult a licensed physician.',
        'AI_SAFETY_BLOCKED'
      );
    }
    throw new AppError(
      502,
      'The AI provider returned an empty or invalid response.',
      'AI_INVALID_RESPONSE'
    );
  }

  return { content: text, provider: 'gemini', model: params.model };
}

async function callOpenAIProvider(params: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  request: AIGenerateRequest;
}): Promise<AIGenerateResult> {
  const root = (
    params.baseUrl?.trim() || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const url = `${root}/chat/completions`;

  const tokenLimit = params.request.maxOutputTokens ?? env.AI_MAX_OUTPUT_TOKENS;
  const usesCompletionTokens = /^(o[1-9]|gpt-5)/i.test(params.model);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    signal: AbortSignal.timeout(params.request.timeoutMs ?? env.AI_TIMEOUT_MS),
    body: JSON.stringify({
      model: params.model,
      temperature: params.request.temperature ?? 0.35,
      ...(usesCompletionTokens
        ? { max_completion_tokens: tokenLimit }
        : { max_tokens: tokenLimit }),
      messages: [
        { role: 'system', content: params.request.systemPrompt },
        ...params.request.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw mapProviderHttpError(response.status, text, {
      provider: 'openai',
      model: params.model,
    });
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  } | null;

  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new AppError(
      502,
      'The AI provider returned an empty or invalid response.',
      'AI_INVALID_RESPONSE'
    );
  }

  return { content: text, provider: 'openai', model: params.model };
}

async function callAnthropicProvider(params: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  request: AIGenerateRequest;
}): Promise<AIGenerateResult> {
  const root = (
    params.baseUrl?.trim() || 'https://api.anthropic.com/v1'
  ).replace(/\/+$/, '');
  const url = `${root}/messages`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    signal: AbortSignal.timeout(params.request.timeoutMs ?? env.AI_TIMEOUT_MS),
    body: JSON.stringify({
      model: params.model,
      system: params.request.systemPrompt,
      max_tokens: params.request.maxOutputTokens ?? env.AI_MAX_OUTPUT_TOKENS,
      temperature: 0.35,
      messages: params.request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw mapProviderHttpError(response.status, text, {
      provider: 'anthropic',
      model: params.model,
    });
  }

  const data = (await response.json().catch(() => null)) as {
    content?: Array<{ type?: string; text?: string }>;
  } | null;

  const text = data?.content
    ?.filter((b) => b.type === 'text')
    .map((b) => b.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new AppError(
      502,
      'The AI provider returned an empty or invalid response.',
      'AI_INVALID_RESPONSE'
    );
  }

  return { content: text, provider: 'anthropic', model: params.model };
}

let testAIProviderOverride: ((request: AIGenerateRequest) => Promise<AIGenerateResult>) | null = null;

export function setAIProviderOverrideForTests(
  fn: ((request: AIGenerateRequest) => Promise<AIGenerateResult>) | null
): void {
  testAIProviderOverride = fn;
}

export async function generateHealthAssistantCompletion(
  request: AIGenerateRequest
): Promise<AIGenerateResult> {
  if (testAIProviderOverride && env.NODE_ENV === 'test') {
    return testAIProviderOverride(request);
  }

  const apiKey = env.AI_API_KEY?.trim() || '';
  const provider = env.AI_PROVIDER;
  const model = resolveProviderModel(provider, env.AI_MODEL);

  if (!apiKey) {
    throw new AppError(
      503,
      'The AI Health Assistant provider is not configured on the server. Set AI_PROVIDER, AI_MODEL, and AI_API_KEY in backend environment variables.',
      'AI_PROVIDER_NOT_CONFIGURED'
    );
  }

  try {
    if (provider === 'openai') {
      return await callOpenAIProvider({
        apiKey,
        model,
        baseUrl: env.AI_BASE_URL,
        request,
      });
    }
    if (provider === 'anthropic') {
      return await callAnthropicProvider({
        apiKey,
        model,
        baseUrl: env.AI_BASE_URL,
        request,
      });
    }
    return await callGeminiProvider({
      apiKey,
      model,
      baseUrl: env.AI_BASE_URL,
      request,
    });
  } catch (err) {
    throw normalizeFetchException(err);
  }
}
