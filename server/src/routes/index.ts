import { Router } from 'express';
import healthRoutes from './health.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createLimiter, createUserLimiter } from '../middleware/rateLimit.js';
import profileRoutes from './profile.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import savedTripRoutes from './savedTrips.routes.js';
import adminRoutes from './admin.routes.js';
import { createFeedbackRouter } from './feedback.routes.js';
import { categoryRouter, destinationRouter } from './destination.routes.js';
import { createExpenseRouter, createPackingRouter, createTripRouter } from './trip.routes.js';
import { createAiRouter } from './ai.routes.js';
import { createCirclesRouter, createCommunityRouter, createJournalRouter } from './social.routes.js';

export interface ApiOptions {
  /** Max credential attempts (login/register/forgot/reset) per IP per 15 min. */
  authRateLimit: number;
  /** Max requests per IP per 15 min across the whole API. */
  apiRateLimit: number;
  /** Max AI itinerary/packing generations per user per hour. */
  aiRateLimit: number;
  /** Max Shivi chat messages per user per 15 minutes. */
  chatRateLimit: number;
  /** Max feedback submissions per user per hour. */
  feedbackRateLimit: number;
  /** Max new community posts + comments + circles + reports per user per hour. */
  communityRateLimit: number;
}

/** Mounts all API route modules under /api. Feature routers are added per phase. */
export function createApiRouter(opts: ApiOptions) {
  const router = Router();
  const fifteenMinutes = 15 * 60 * 1000;

  router.use(createLimiter({ windowMs: fifteenMinutes, limit: opts.apiRateLimit }));

  const credentialLimiter = createLimiter({
    windowMs: fifteenMinutes,
    limit: opts.authRateLimit,
    message: 'Too many attempts. Please wait a few minutes and try again.',
  });

  // One shared per-user budget across all itinerary-generation endpoints.
  const aiLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    limit: opts.aiRateLimit,
    message: "You've generated a lot of itineraries in the last hour. Please try again a little later.",
  });

  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRouter(credentialLimiter));
  router.use('/profile', profileRoutes);
  router.use('/destinations', destinationRouter);
  router.use('/categories', categoryRouter);
  router.use('/dashboard', dashboardRoutes);
  router.use('/trips', createTripRouter(aiLimiter));
  router.use('/saved-trips', savedTripRoutes);
  router.use('/expenses', createExpenseRouter());
  router.use('/packing', createPackingRouter());
  const chatLimiter = createUserLimiter({
    windowMs: fifteenMinutes,
    limit: opts.chatRateLimit,
    message: "You're chatting faster than Shivi can keep up! Please wait a few minutes and try again.",
  });
  router.use('/ai', createAiRouter(aiLimiter, chatLimiter));
  router.use(
    '/feedback',
    createFeedbackRouter(
      createUserLimiter({ windowMs: 60 * 60 * 1000, limit: opts.feedbackRateLimit, message: 'Thanks for all the feedback! Please try again in a little while.' }),
    ),
  );
  const communityLimiter = createUserLimiter({
    windowMs: 60 * 60 * 1000,
    limit: opts.communityRateLimit,
    message: "You've posted a lot in the last hour. Please take a short break and try again later.",
  });
  router.use('/journal', createJournalRouter());
  router.use('/community', createCommunityRouter(communityLimiter));
  router.use('/circles', createCirclesRouter(communityLimiter));
  router.use('/admin', adminRoutes);

  return router;
}
