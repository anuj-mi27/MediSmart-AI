import type { Request } from 'express';
import { AIMessageRole } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { recordAuditLog } from './auditService.js';
import {
  generateHealthAssistantCompletion,
  getAIProviderStatus,
} from './aiProviderService.js';
import {
  evaluateEmergencySafety,
  HEALTHCARE_SYSTEM_PROMPT,
} from './aiSafety.js';
import { AppError } from '../utils/httpError.js';
import type {
  listConversationsQuerySchema,
  sendAiChatSchema,
} from '../validation/aiSchemas.js';

const CONTEXT_HISTORY_LIMIT = 10;

function getAuditCtx(patientId: string, req?: Request) {
  return {
    userId: patientId,
    targetUserId: patientId,
    eventType: 'ACCOUNT' as const,
    ipAddress: req?.ip ?? null,
    userAgent: req?.get('user-agent') ?? null,
  };
}

export function deriveConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Health Conversation';
  if (cleaned.length <= 56) return cleaned;
  return `${cleaned.slice(0, 53).trimEnd()}...`;
}

function serializeMessage(msg: {
  id: string;
  conversationId: string;
  role: AIMessageRole;
  content: string;
  isEmergencyFlag: boolean;
  providerUsed: string | null;
  modelUsed: string | null;
  createdAt: Date;
}) {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    role: msg.role,
    content: msg.content,
    isEmergencyFlag: msg.isEmergencyFlag,
    providerUsed: msg.providerUsed,
    modelUsed: msg.modelUsed,
    createdAt: msg.createdAt.toISOString(),
  };
}

export function getAiAssistantStatus() {
  return {
    ...getAIProviderStatus(),
    contextMemoryMessages: CONTEXT_HISTORY_LIMIT,
    privacyPolicy:
      'Your AI conversations are private to your account, never automatically shared with doctors or platform administrators, and excluded from analytics. Medical records and appointments are never auto-loaded into AI prompts.',
  };
}

export async function listPatientAiConversations(
  patientId: string,
  query: z.infer<typeof listConversationsQuerySchema>
) {
  const skip = (query.page - 1) * query.limit;
  const where = { patientId };

  const [total, conversations] = await Promise.all([
    prisma.aIConversation.count({ where }),
    prisma.aIConversation.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true, role: true },
        },
      },
    }),
  ]);

  return {
    conversations: conversations.map((conv) => ({
      id: conv.id,
      title: conv.title,
      messageCount: conv._count.messages,
      lastMessageAt: conv.messages[0]?.createdAt.toISOString() ?? conv.updatedAt.toISOString(),
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createPatientAiConversation(
  patientId: string,
  title?: string,
  req?: Request
) {
  const created = await prisma.aIConversation.create({
    data: {
      patientId,
      title: title?.trim() || 'New Health Conversation',
    },
  });

  await recordAuditLog('AI_CONVERSATION_CREATED', getAuditCtx(patientId, req), {
    conversationId: created.id,
  });

  return {
    id: created.id,
    title: created.title,
    messageCount: 0,
    lastMessageAt: created.createdAt.toISOString(),
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    messages: [],
  };
}

export async function getPatientAiConversationById(
  patientId: string,
  conversationId: string
) {
  const conv = await prisma.aIConversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!conv || conv.patientId !== patientId) {
    throw new AppError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  }

  return {
    id: conv.id,
    title: conv.title,
    messageCount: conv.messages.length,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
    messages: conv.messages.map(serializeMessage),
  };
}

export async function renamePatientAiConversation(
  patientId: string,
  conversationId: string,
  title: string,
  req?: Request
) {
  const existing = await prisma.aIConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, patientId: true },
  });

  if (!existing || existing.patientId !== patientId) {
    throw new AppError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  }

  const updated = await prisma.aIConversation.update({
    where: { id: conversationId },
    data: { title: title.trim() },
    include: { _count: { select: { messages: true } } },
  });

  await recordAuditLog('AI_CONVERSATION_RENAMED', getAuditCtx(patientId, req), {
    conversationId: updated.id,
  });

  return {
    id: updated.id,
    title: updated.title,
    messageCount: updated._count.messages,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deletePatientAiConversation(
  patientId: string,
  conversationId: string,
  req?: Request
) {
  const existing = await prisma.aIConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, patientId: true },
  });

  if (!existing || existing.patientId !== patientId) {
    throw new AppError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  }

  await prisma.aIConversation.delete({
    where: { id: conversationId },
  });

  await recordAuditLog('AI_CONVERSATION_DELETED', getAuditCtx(patientId, req), {
    conversationId,
  });

  return {
    deletedConversationId: conversationId,
    message: 'Conversation permanently deleted.',
  };
}

export async function sendPatientAiChat(
  patientId: string,
  input: z.infer<typeof sendAiChatSchema>,
  req?: Request
) {
  let existingConversation: { id: string; patientId: string; title: string } | null = null;
  let priorMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  if (input.conversationId) {
    const conv = await prisma.aIConversation.findUnique({
      where: { id: input.conversationId },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: CONTEXT_HISTORY_LIMIT,
          select: { role: true, content: true },
        },
      },
    });

    if (!conv || conv.patientId !== patientId) {
      throw new AppError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
    }

    existingConversation = { id: conv.id, patientId: conv.patientId, title: conv.title };
    priorMessages = [...conv.messages]
      .reverse()
      .map((m) => ({
        role: m.role === AIMessageRole.ASSISTANT ? 'assistant' : 'user',
        content: m.content,
      }));
  }

  // Deterministic Emergency Safety Layer runs BEFORE calling external AI model
  const emergencyCheck = evaluateEmergencySafety(input.message);
  let assistantContent: string;
  let providerUsed: string;
  let modelUsed: string;
  let isEmergencyFlag = false;

  if (emergencyCheck.isEmergency && emergencyCheck.response) {
    assistantContent = emergencyCheck.response;
    providerUsed = 'safety-guard';
    modelUsed = 'deterministic-emergency-layer';
    isEmergencyFlag = true;
  } else {
    const aiReply = await generateHealthAssistantCompletion({
      systemPrompt: HEALTHCARE_SYSTEM_PROMPT,
      messages: [...priorMessages, { role: 'user', content: input.message }],
    });
    assistantContent = aiReply.content;
    providerUsed = aiReply.provider;
    modelUsed = aiReply.model;
  }

  const saved = await prisma.$transaction(async (tx) => {
    let conversationId = existingConversation?.id;
    let conversationTitle = existingConversation?.title;

    if (!conversationId) {
      const createdConv = await tx.aIConversation.create({
        data: {
          patientId,
          title: deriveConversationTitle(input.message),
        },
      });
      conversationId = createdConv.id;
      conversationTitle = createdConv.title;
    } else if (
      conversationTitle === 'New Health Conversation' &&
      priorMessages.length === 0
    ) {
      conversationTitle = deriveConversationTitle(input.message);
      await tx.aIConversation.update({
        where: { id: conversationId },
        data: { title: conversationTitle },
      });
    }

    const userMessage = await tx.aIMessage.create({
      data: {
        conversationId,
        role: AIMessageRole.USER,
        content: input.message,
      },
    });

    const assistantMessage = await tx.aIMessage.create({
      data: {
        conversationId,
        role: AIMessageRole.ASSISTANT,
        content: assistantContent,
        isEmergencyFlag,
        providerUsed,
        modelUsed,
      },
    });

    const updatedConv = await tx.aIConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
      include: { _count: { select: { messages: true } } },
    });

    return {
      conversation: {
        id: updatedConv.id,
        title: updatedConv.title,
        messageCount: updatedConv._count.messages,
        createdAt: updatedConv.createdAt.toISOString(),
        updatedAt: updatedConv.updatedAt.toISOString(),
      },
      userMessage: serializeMessage(userMessage),
      assistantMessage: serializeMessage(assistantMessage),
    };
  });

  await recordAuditLog(
    isEmergencyFlag ? 'AI_EMERGENCY_SAFETY_TRIGGERED' : 'AI_CHAT_MESSAGE_SENT',
    getAuditCtx(patientId, req),
    {
      conversationId: saved.conversation.id,
      isEmergency: isEmergencyFlag,
      provider: providerUsed,
      ...(emergencyCheck.category ? { emergencyCategory: emergencyCheck.category } : {}),
    }
  );

  return {
    ...saved,
    emergencyTriggered: isEmergencyFlag,
  };
}
