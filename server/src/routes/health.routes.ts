import { Router } from 'express';
import { checkDatabase } from '../database/pool.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/', async (_req, res) => {
  sendSuccess(res, {
    status: 'ok',
    service: 'safar-api',
    timestamp: new Date().toISOString(),
    database: await checkDatabase(),
    gemini: env.GEMINI_API_KEY ? 'configured' : 'not_configured',
  });
});

export default router;
