import { Router, type Request } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import {
  activityQuerySchema,
  adminDestinationQuerySchema,
  adminFeedbackQuerySchema,
  adminTripQuerySchema,
  adminUserQuerySchema,
  categorySchema,
  destinationSchema,
  idSchema,
  recommendationSchema,
  updateFeedbackSchema,
  userRoleSchema,
  userStatusSchema,
} from '../validators/admin.validators.js';
import * as users from '../services/admin/users.service.js';
import * as catalog from '../services/admin/catalog.service.js';
import * as insights from '../services/admin/insights.service.js';
import * as feedback from '../services/feedback.service.js';
import * as moderation from '../services/admin/moderation.service.js';
import type { AuditContext } from '../services/admin/audit.js';
import {
  adminCircleStatusSchema,
  adminContentQuerySchema,
  adminReportQuerySchema,
  contentStatusSchema,
  resolveReportSchema,
} from '../validators/social.validators.js';

const router = Router();

// Every admin route: signed in AND role re-checked from the database (never trusted from the token).
router.use(requireAuth, requireRole('admin'));

const audit = (req: Request): AuditContext => ({ adminId: req.user!.id, ip: req.ip ?? null });
const id = (req: Request) => idSchema.parse(req.params.id);

// Overview & insights
router.get('/dashboard', async (_req, res) => sendSuccess(res, await insights.getDashboard()));
router.get('/analytics', async (_req, res) => sendSuccess(res, await insights.getAnalytics()));
router.get('/settings', async (_req, res) => sendSuccess(res, await insights.getSettings()));
router.get('/activity-logs', async (req, res) => {
  const { items, meta } = await insights.listActivity(activityQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});

// Users
router.get('/users', async (req, res) => {
  const { items, meta } = await users.listUsers(adminUserQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.get('/users/:id', async (req, res) => sendSuccess(res, await users.getUser(id(req))));
router.put('/users/:id/status', validateBody(userStatusSchema), async (req, res) =>
  sendSuccess(res, await users.setUserStatus(audit(req), id(req), req.body.status)),
);
router.put('/users/:id/role', validateBody(userRoleSchema), async (req, res) =>
  sendSuccess(res, await users.setUserRole(audit(req), id(req), req.body.role)),
);

// Trips (read-only)
router.get('/trips', async (req, res) => {
  const { items, meta } = await users.listAllTrips(adminTripQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});

// Destinations
router.get('/destinations', async (req, res) => {
  const { items, meta } = await catalog.listDestinationsAdmin(adminDestinationQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.get('/destinations/:id', async (req, res) => sendSuccess(res, await catalog.getDestinationAdmin(id(req))));
router.post('/destinations', validateBody(destinationSchema), async (req, res) =>
  sendSuccess(res, await catalog.createDestination(audit(req), req.body), 201),
);
router.put('/destinations/:id', validateBody(destinationSchema), async (req, res) =>
  sendSuccess(res, await catalog.updateDestination(audit(req), id(req), req.body)),
);
router.delete('/destinations/:id', async (req, res) => {
  await catalog.deleteDestination(audit(req), id(req));
  sendSuccess(res, { message: 'Destination deleted' });
});

// Categories
router.get('/categories', async (_req, res) => sendSuccess(res, await catalog.listCategoriesAdmin()));
router.post('/categories', validateBody(categorySchema), async (req, res) =>
  sendSuccess(res, await catalog.createCategory(audit(req), req.body), 201),
);
router.put('/categories/:id', validateBody(categorySchema), async (req, res) =>
  sendSuccess(res, await catalog.updateCategory(audit(req), id(req), req.body)),
);
router.delete('/categories/:id', async (req, res) => {
  await catalog.deleteCategory(audit(req), id(req));
  sendSuccess(res, { message: 'Category deleted' });
});

// Recommendations
router.get('/recommendations', async (_req, res) => sendSuccess(res, await catalog.listRecommendations()));
router.post('/recommendations', validateBody(recommendationSchema), async (req, res) =>
  sendSuccess(res, await catalog.createRecommendation(audit(req), req.body), 201),
);
router.put('/recommendations/:id', validateBody(recommendationSchema), async (req, res) =>
  sendSuccess(res, await catalog.updateRecommendation(audit(req), id(req), req.body)),
);
router.delete('/recommendations/:id', async (req, res) => {
  await catalog.deleteRecommendation(audit(req), id(req));
  sendSuccess(res, { message: 'Recommendation deleted' });
});

// Feedback
router.get('/feedback', async (req, res) => {
  const { items, meta } = await feedback.listFeedbackAdmin(adminFeedbackQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.put('/feedback/:id', validateBody(updateFeedbackSchema), async (req, res) =>
  sendSuccess(res, await feedback.updateFeedbackAdmin(audit(req), id(req), req.body)),
);

// Community moderation
router.get('/reports', async (req, res) => {
  const { items, meta } = await moderation.listReports(adminReportQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.put('/reports/:id', validateBody(resolveReportSchema), async (req, res) =>
  sendSuccess(res, await moderation.resolveReport(audit(req), id(req), req.body.status)),
);
router.get('/community/posts', async (req, res) => {
  const { items, meta } = await moderation.listPostsAdmin(adminContentQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.put('/community/posts/:id/status', validateBody(contentStatusSchema), async (req, res) =>
  sendSuccess(res, await moderation.setContentStatus(audit(req), 'post', id(req), req.body.status)),
);
router.put('/community/comments/:id/status', validateBody(contentStatusSchema), async (req, res) =>
  sendSuccess(res, await moderation.setContentStatus(audit(req), 'comment', id(req), req.body.status)),
);
router.get('/circles', async (req, res) => {
  const { items, meta } = await moderation.listCirclesAdmin(adminContentQuerySchema.parse(req.query));
  sendSuccess(res, items, 200, meta);
});
router.put('/circles/:id/status', validateBody(adminCircleStatusSchema), async (req, res) =>
  sendSuccess(res, await moderation.setCircleStatusAdmin(audit(req), id(req), req.body.status)),
);

export default router;
