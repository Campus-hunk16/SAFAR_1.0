import jwt, { TokenExpiredError } from 'jsonwebtoken';
import { createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

/**
 * Token design (explained simply):
 * - ACCESS token: a short-lived (15 min) signed JWT the client sends in the
 *   Authorization header. Kept in memory only, never in localStorage.
 * - REFRESH token: a long random string stored in an HTTP-only cookie that
 *   JavaScript cannot read. The database stores only an HMAC hash of it, so a
 *   leaked database cannot be used to log in. Each use replaces it (rotation).
 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const ISSUER = 'safar-api';
const AUDIENCE = 'safar-client';

export type Role = 'user' | 'admin';

function secrets() {
  if (!env.JWT_ACCESS_SECRET || !env.JWT_REFRESH_SECRET) {
    throw AppError.serviceUnavailable('Authentication is not configured on the server (JWT secrets missing).');
  }
  return { access: env.JWT_ACCESS_SECRET, refresh: env.JWT_REFRESH_SECRET };
}

export function signAccessToken(userId: string, role: Role): string {
  return jwt.sign({ role }, secrets().access, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): { userId: string } {
  const { access } = secrets();
  try {
    const payload = jwt.verify(token, access, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    if (typeof payload === 'string' || !payload.sub) throw new Error('bad payload');
    return { userId: payload.sub };
  } catch (err) {
    if (err instanceof TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Your session has expired. Please refresh.');
    }
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
  }
}

/** Cryptographically random opaque token (refresh / password reset). */
export function generateOpaqueToken(): string {
  return randomBytes(48).toString('base64url');
}

/** Keyed hash used to store opaque tokens. 64 hex chars → CHAR(64) column. */
export function hashToken(token: string): string {
  return createHmac('sha256', secrets().refresh).update(token).digest('hex');
}
