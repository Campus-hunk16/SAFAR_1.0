import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { sendSuccess } from '../utils/response.js';
import { getDashboard } from '../services/dashboard.service.js';

const router = Router();

// Signed-in user's own dashboard only (no :id parameter).
router.get('/', requireAuth, async (req, res) => {
  sendSuccess(res, await getDashboard(req.user!.id));
});

export default router;
