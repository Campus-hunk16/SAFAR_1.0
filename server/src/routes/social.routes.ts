import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import * as journal from '../services/journal.service.js';
import * as community from '../services/community.service.js';
import * as circles from '../services/circles.service.js';
import {
  circleQuerySchema,
  circleSchema,
  circleStatusSchema,
  commentSchema,
  createJournalSchema,
  journalQuerySchema,
  postQuerySchema,
  postSchema,
  reportSchema,
  updateCircleSchema,
  updateJournalSchema,
  updatePostSchema,
} from '../validators/social.validators.js';

const uuid = z.uuid('Invalid id');
const id = (req: Request, key = 'id') => uuid.parse(req.params[key]);
const me = (req: Request) => req.user!.id;

/** /journal — private travel journal. */
export function createJournalRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get('/', async (req, res) => {
    const { items, meta } = await journal.listEntries(me(req), journalQuerySchema.parse(req.query));
    sendSuccess(res, items, 200, meta);
  });
  router.post('/', validateBody(createJournalSchema), async (req, res) => sendSuccess(res, await journal.createEntry(me(req), req.body), 201));
  router.get('/:id', async (req, res) => sendSuccess(res, await journal.getEntry(me(req), id(req))));
  router.put('/:id', validateBody(updateJournalSchema), async (req, res) => sendSuccess(res, await journal.updateEntry(me(req), id(req), req.body)));
  router.delete('/:id', async (req, res) => sendSuccess(res, await journal.deleteEntry(me(req), id(req))));
  return router;
}

/** /community — posts, comments, likes, reports and blocks. `writeLimiter` caps new content per user. */
export function createCommunityRouter(writeLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  router.get('/posts', async (req, res) => {
    const { items, meta } = await community.listPosts(me(req), postQuerySchema.parse(req.query));
    sendSuccess(res, items, 200, meta);
  });
  router.post('/posts', writeLimiter, validateBody(postSchema), async (req, res) => sendSuccess(res, await community.createPost(me(req), req.body), 201));
  router.get('/posts/:id', async (req, res) => sendSuccess(res, await community.getPost(me(req), id(req))));
  router.put('/posts/:id', validateBody(updatePostSchema), async (req, res) => sendSuccess(res, await community.updatePost(me(req), id(req), req.body)));
  router.delete('/posts/:id', async (req, res) => sendSuccess(res, await community.deletePost(me(req), id(req))));

  router.post('/posts/:id/like', async (req, res) => sendSuccess(res, await community.setLike(me(req), id(req), true)));
  router.delete('/posts/:id/like', async (req, res) => sendSuccess(res, await community.setLike(me(req), id(req), false)));

  router.post('/posts/:id/comments', writeLimiter, validateBody(commentSchema), async (req, res) =>
    sendSuccess(res, await community.addComment(me(req), id(req), req.body.content), 201),
  );
  router.put('/comments/:id', validateBody(commentSchema), async (req, res) => sendSuccess(res, await community.updateComment(me(req), id(req), req.body.content)));
  router.delete('/comments/:id', async (req, res) => sendSuccess(res, await community.deleteComment(me(req), id(req))));

  router.post('/reports', writeLimiter, validateBody(reportSchema), async (req, res) => sendSuccess(res, await community.report(me(req), req.body), 201));

  router.get('/blocks', async (req, res) => sendSuccess(res, await community.listBlocks(me(req))));
  router.post('/blocks/:userId', async (req, res) => sendSuccess(res, await community.block(me(req), id(req, 'userId')), 201));
  router.delete('/blocks/:userId', async (req, res) => sendSuccess(res, await community.unblock(me(req), id(req, 'userId'))));
  return router;
}

/** /circles — temporary, date-bound travel circles. */
export function createCirclesRouter(writeLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);
  router.get('/', async (req, res) => {
    const { items, meta } = await circles.listCircles(me(req), circleQuerySchema.parse(req.query));
    sendSuccess(res, items, 200, meta);
  });
  router.get('/mine', async (req, res) => sendSuccess(res, await circles.listMyCircles(me(req))));
  router.post('/', writeLimiter, validateBody(circleSchema), async (req, res) => sendSuccess(res, await circles.createCircle(me(req), req.body), 201));
  router.get('/:id', async (req, res) => sendSuccess(res, await circles.getCircle(me(req), id(req))));
  router.put('/:id', validateBody(updateCircleSchema), async (req, res) => sendSuccess(res, await circles.updateCircle(me(req), id(req), req.body)));
  router.put('/:id/status', validateBody(circleStatusSchema), async (req, res) =>
    sendSuccess(res, await circles.setCircleStatus(me(req), id(req), req.body.status)),
  );
  router.post('/:id/join', async (req, res) => sendSuccess(res, await circles.joinCircle(me(req), id(req))));
  router.delete('/:id/join', async (req, res) => sendSuccess(res, await circles.leaveCircle(me(req), id(req))));
  router.delete('/:id/members/:userId', async (req, res) =>
    sendSuccess(res, await circles.removeMember(me(req), id(req), id(req, 'userId'))),
  );
  return router;
}
