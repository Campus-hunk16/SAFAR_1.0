import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import * as saved from '../services/savedTrips.service.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  sendSuccess(res, await saved.listSavedTrips(req.user!.id));
});

router.post('/', validateBody(z.object({ tripId: z.uuid('Invalid trip id') })), async (req, res) => {
  sendSuccess(res, await saved.saveTrip(req.user!.id, req.body.tripId), 201);
});

/** `:id` may be the bookmark id or the trip id. */
router.delete('/:id', async (req, res) => {
  sendSuccess(res, await saved.unsaveTrip(req.user!.id, z.uuid('Invalid id').parse(req.params.id)));
});

export default router;
