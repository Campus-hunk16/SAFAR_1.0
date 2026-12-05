import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { db } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken, type Role } from '../utils/tokens.js';

/**
 * Requires a valid `Authorization: Bearer <access token>`.
 * The user is re-loaded from the database each time so that suspensions and
 * role changes take effect immediately (the token's role claim is not trusted).
 */
export const requireAuth: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(AppError.unauthorized());

  const { userId } = verifyAccessToken(header.slice(7).trim());
  const { rows } = await db().query<NonNullable<Request['user']>>(
    'SELECT id, email, role, status FROM users WHERE id = $1',
    [userId],
  );
  const user = rows[0];
  if (!user) return next(new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token'));
  if (user.status !== 'active') return next(new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.'));

  req.user = user;
  next();
};

/**
 * For public routes that personalise when signed in (e.g. "isFavorite").
 * No Authorization header → continue anonymously. A header that IS sent must
 * be valid (an expired token returns 401 so the client refreshes and retries,
 * instead of silently getting an anonymous response).
 */
export const optionalAuth: RequestHandler = async (req, res, next) => {
  if (!req.headers.authorization) return next();
  return requireAuth(req, res, next);
};

/** Must run after requireAuth. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}
