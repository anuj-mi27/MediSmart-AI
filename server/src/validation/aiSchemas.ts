import { z } from 'zod';

export const createConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Title must be at least 2 characters.')
      .max(120, 'Title cannot exceed 120 characters.')
      .optional(),
  })
  .strict();

export const renameConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Conversation title must be at least 2 characters.')
      .max(120, 'Conversation title cannot exceed 120 characters.'),
  })
  .strict();

export const sendAiChatSchema = z
  .object({
    conversationId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
    message: z
      .string()
      .trim()
      .min(1, 'Please enter a health question.')
      .max(2000, 'Message cannot exceed 2000 characters.'),
  })
  .strict();

export const listConversationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
