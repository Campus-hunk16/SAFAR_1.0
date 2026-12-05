import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import * as itineraries from '../services/itinerary.service.js';
import * as chat from '../services/chat.service.js';
import { chatSchema, renameSessionSchema, sessionIdSchema } from '../validators/chat.validators.js';

/** AI endpoints: itinerary generation (alias) and Shivi chat. All scoped to the signed-in user. */
export function createAiRouter(aiLimiter: RequestHandler, chatLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  // Same as POST /trips/:id/itinerary/generate, addressed by body.
  router.post('/generate-itinerary', aiLimiter, validateBody(z.object({ tripId: z.uuid() })), async (req, res) => {
    sendSuccess(res, await itineraries.generateItinerary(req.user!.id, req.body.tripId), 201);
  });

  // Shivi
  router.post('/chat', chatLimiter, validateBody(chatSchema), async (req, res) => {
    sendSuccess(res, await chat.sendMessage(req.user!.id, req.body), 201);
  });

  router.get('/sessions', async (req, res) => {
    sendSuccess(res, await chat.listSessions(req.user!.id));
  });

  router.get('/sessions/:id/messages', async (req, res) => {
    sendSuccess(res, await chat.getMessages(req.user!.id, sessionIdSchema.parse(req.params.id)));
  });

  router.patch('/sessions/:id', validateBody(renameSessionSchema), async (req, res) => {
    sendSuccess(res, await chat.renameSession(req.user!.id, sessionIdSchema.parse(req.params.id), req.body.title));
  });

  router.delete('/sessions/:id', async (req, res) => {
    await chat.deleteSession(req.user!.id, sessionIdSchema.parse(req.params.id));
    sendSuccess(res, { message: 'Conversation deleted' });
  });

  return router;
}
