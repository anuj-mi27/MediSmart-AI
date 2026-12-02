import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  requireAuth,
  requireRole,
  requireVerifiedAccount,
} from '../middleware/authMiddleware.js';
import { aiChatRateLimiter } from '../middleware/rateLimiters.js';
import { requireCsrfToken } from '../middleware/security.js';
import {
  createPatientAiConversation,
  deletePatientAiConversation,
  getAiAssistantStatus,
  getPatientAiConversationById,
  listPatientAiConversations,
  renamePatientAiConversation,
  sendPatientAiChat,
} from '../services/aiChatService.js';
import {
  createConversationSchema,
  listConversationsQuerySchema,
  renameConversationSchema,
  sendAiChatSchema,
} from '../validation/aiSchemas.js';

export const aiRouter = Router();

// Strictly enforce authenticated, email+phone verified PATIENT role on all /api/ai/* routes
aiRouter.use(requireAuth, requireVerifiedAccount, requireRole(Role.PATIENT));

aiRouter.get('/status', (_req, res) => {
  res.status(200).json(getAiAssistantStatus());
});

aiRouter.get('/conversations', async (req, res, next) => {
  try {
    const query = listConversationsQuerySchema.parse(req.query);
    const data = await listPatientAiConversations(req.authUser!.id, query);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/conversations', requireCsrfToken, async (req, res, next) => {
  try {
    const input = createConversationSchema.parse(req.body ?? {});
    const conversation = await createPatientAiConversation(
      req.authUser!.id,
      input.title,
      req
    );
    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/conversations/:id', async (req, res, next) => {
  try {
    const conversation = await getPatientAiConversationById(
      req.authUser!.id,
      String(req.params.id)
    );
    res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

aiRouter.put('/conversations/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const input = renameConversationSchema.parse(req.body);
    const conversation = await renamePatientAiConversation(
      req.authUser!.id,
      String(req.params.id),
      input.title,
      req
    );
    res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
});

aiRouter.delete('/conversations/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const result = await deletePatientAiConversation(
      req.authUser!.id,
      String(req.params.id),
      req
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/chat', aiChatRateLimiter, requireCsrfToken, async (req, res, next) => {
  try {
    const input = sendAiChatSchema.parse(req.body);
    const result = await sendPatientAiChat(req.authUser!.id, input, req);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
