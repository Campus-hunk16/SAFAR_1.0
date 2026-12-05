import { Router, type RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import { createFeedbackSchema } from '../validators/admin.validators.js';
import * as feedback from '../services/feedback.service.js';

/** Travellers send feedback and see their own submissions (with the admin's status/note). */
export function createFeedbackRouter(feedbackLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.post('/', feedbackLimiter, validateBody(createFeedbackSchema), async (req, res) => {
    sendSuccess(res, await feedback.submitFeedback(req.user!.id, req.body), 201);
  });
  router.get('/', async (req, res) => {
    sendSuccess(res, await feedback.listMyFeedback(req.user!.id));
  });
  return router;
}
