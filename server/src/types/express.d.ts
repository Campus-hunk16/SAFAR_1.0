import type { Role } from '../utils/tokens.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. Loaded fresh from the database on every request. */
      user?: { id: string; email: string; role: Role; status: 'active' | 'suspended' };
    }
  }
}

export {};
