import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/AppError.js';

/** Builds an IP-based limiter that responds with the standard SAFAR error envelope. */
export function createLimiter(opts: { windowMs: number; limit: number; message?: string }) {
  return rateLimit({
    windowMs: opts.windowMs,
    limit: opts.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.tooManyRequests(opts.message)),
  });
}

/**
 * Per-account limiter for expensive AI calls. Must run after requireAuth.
 * Keyed by user id, so one person can't exhaust the shared Gemini quota.
 */
export function createUserLimiter(opts: { windowMs: number; limit: number; message?: string }) {
  return rateLimit({
    windowMs: opts.windowMs,
    limit: opts.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.user!.id}`,
    handler: (_req, _res, next) => next(AppError.tooManyRequests(opts.message)),
  });
}
