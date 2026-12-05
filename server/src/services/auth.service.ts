import type { PoolClient } from 'pg';
import { db, withTransaction } from '../database/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../utils/password.js';
import {
  REFRESH_TOKEN_TTL_MS,
  RESET_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
} from '../utils/tokens.js';
import { avatarFromDb, toPublicUser, type PublicUser, type UserRow } from './user.mapper.js';
import type { AdminLoginInput, LoginInput, RegisterInput } from '../validators/auth.validators.js';

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string; // raw value — goes ONLY into the HTTP-only cookie
}

/** A refresh token revoked within this window is treated as a harmless race
 *  (e.g. two tabs refreshing at once), not as token theft. */
const REUSE_GRACE_MS = 10_000;

const USER_COLUMNS = 'id, email, password_hash, full_name, role, status, onboarding_completed, last_login_at, created_at';

async function issueRefreshToken(client: PoolClient, userId: string, userAgent?: string) {
  const raw = generateOpaqueToken();
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [userId, hashToken(raw), new Date(Date.now() + REFRESH_TOKEN_TTL_MS), userAgent?.slice(0, 300) ?? null],
  );
  return { raw, id: rows[0].id };
}

export async function register(input: RegisterInput, userAgent?: string): Promise<AuthResult> {
  const passwordHash = await hashPassword(input.password);
  return withTransaction(async (client) => {
    const existing = await client.query('SELECT 1 FROM users WHERE email = $1', [input.email]);
    if (existing.rowCount) throw AppError.conflict('An account with this email already exists.');

    // role is never taken from input — new accounts are always 'user'.
    const { rows } = await client.query<UserRow>(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'user') RETURNING ${USER_COLUMNS}`,
      [input.email, passwordHash, input.fullName],
    );
    const user = rows[0];
    await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [user.id]);
    await client.query('INSERT INTO preferences (user_id) VALUES ($1)', [user.id]);

    const refresh = await issueRefreshToken(client, user.id, userAgent);
    return { user: toPublicUser(user), accessToken: signAccessToken(user.id, user.role), refreshToken: refresh.raw };
  });
}

export async function login(input: LoginInput, userAgent?: string): Promise<AuthResult> {
  const { rows } = await db().query<UserRow>(
    `SELECT ${USER_COLUMNS}, (SELECT p.avatar_url FROM user_profiles p WHERE p.user_id = users.id) AS avatar_url
       FROM users WHERE email = $1`,
    [input.email],
  );
  const user = rows[0];

  if (!user) {
    await burnPasswordCheck(input.password);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  if (!(await verifyPassword(input.password, user.password_hash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  if (user.status !== 'active') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended. Please contact support.');
  }

  return startSession(user, userAgent);
}

function startSession(user: UserRow, userAgent?: string): Promise<AuthResult> {
  return withTransaction(async (client) => {
    await client.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
    const refresh = await issueRefreshToken(client, user.id, userAgent);
    return { user: toPublicUser(user), accessToken: signAccessToken(user.id, user.role), refreshToken: refresh.raw };
  });
}

/**
 * Admin login page: only accounts with role 'admin' and a username can sign in here.
 * Travellers get the same generic error, so the page reveals nothing about who exists.
 */
export async function adminLogin(input: AdminLoginInput, userAgent?: string): Promise<AuthResult> {
  const invalid = new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect admin username or password.');
  const { rows } = await db().query<UserRow>(
    `SELECT ${USER_COLUMNS}, (SELECT p.avatar_url FROM user_profiles p WHERE p.user_id = users.id) AS avatar_url
       FROM users WHERE lower(username) = $1 AND role = 'admin'`,
    [input.username],
  );
  const user = rows[0];
  if (!user) {
    await burnPasswordCheck(input.password);
    throw invalid;
  }
  if (!(await verifyPassword(input.password, user.password_hash))) throw invalid;
  if (user.status !== 'active') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended. Please contact support.');
  }
  return startSession(user, userAgent);
}

/**
 * Rotates a refresh token: the old one is revoked and linked to its
 * replacement. Presenting an already-revoked token (outside a short grace
 * window) signals theft, so ALL of that user's sessions are revoked.
 */
export async function refresh(rawToken: string | undefined, userAgent?: string): Promise<AuthResult> {
  const invalid = new AppError(401, 'INVALID_REFRESH_TOKEN', 'Your session has ended. Please log in again.');
  if (!rawToken) throw invalid;
  const tokenHash = hashToken(rawToken);

  const outcome = await withTransaction(async (client) => {
    const { rows } = await client.query<
      { id: string; user_id: string; expires_at: Date; revoked_at: Date | null } & Omit<UserRow, 'id'>
    >(
      `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at,
              u.email, u.password_hash, u.full_name, u.role, u.status, u.onboarding_completed,
              u.last_login_at, u.created_at,
              (SELECT p.avatar_url FROM user_profiles p WHERE p.user_id = u.id) AS avatar_url
         FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
        WHERE rt.token_hash = $1
        FOR UPDATE OF rt`,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) return { kind: 'invalid' as const };

    if (row.revoked_at) {
      if (Date.now() - new Date(row.revoked_at).getTime() > REUSE_GRACE_MS) {
        await client.query(
          'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [row.user_id],
        );
      }
      return { kind: 'invalid' as const };
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) return { kind: 'invalid' as const };
    if (row.status !== 'active') return { kind: 'suspended' as const };

    const next = await issueRefreshToken(client, row.user_id, userAgent);
    await client.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [
      row.id,
      next.id,
    ]);
    const user = toPublicUser({ ...row, id: row.user_id });
    return {
      kind: 'ok' as const,
      result: { user, accessToken: signAccessToken(user.id, user.role), refreshToken: next.raw },
    };
  });

  if (outcome.kind === 'suspended') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
  }
  if (outcome.kind === 'invalid') throw invalid;
  return outcome.result;
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await db().query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [
    hashToken(rawToken),
  ]);
}

/**
 * Creates a single-use reset token (30 min). Always behaves the same whether
 * or not the email exists, so it can't be used to discover accounts.
 *
 * Email delivery is NOT configured (no external services in the MVP). In
 * development the reset link is printed to the API console instead.
 */
export async function forgotPassword(email: string): Promise<void> {
  const { rows } = await db().query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1 AND status = 'active'`,
    [email],
  );
  const user = rows[0];
  if (!user) return;

  const raw = generateOpaqueToken();
  await withTransaction(async (client) => {
    // Only the newest link should work.
    await client.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [
      user.id,
    ]);
    await client.query('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
      user.id,
      hashToken(raw),
      new Date(Date.now() + RESET_TOKEN_TTL_MS),
    ]);
  });

  if (env.NODE_ENV === 'development') {
    console.log(`\n[DEV] Password reset link for ${email} (valid 30 min):\n${env.CLIENT_URL}/reset-password?token=${raw}\n`);
  }
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM password_reset_tokens
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [hashToken(rawToken)],
    );
    const token = rows[0];
    if (!token) throw new AppError(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired.');

    await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [token.user_id, passwordHash]);
    await client.query('UPDATE password_reset_tokens SET used_at = now() WHERE id = $1', [token.id]);
    // Sign out every existing session after a password change.
    await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [
      token.user_id,
    ]);
  });
}

/**
 * Changes the password after verifying the current one, then signs out every
 * OTHER session (the device making the change stays signed in).
 */
export async function changePassword(userId: string, currentPassword: string, newPassword: string, currentRefreshToken?: string) {
  const { rows } = await db().query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (!rows[0] || !(await verifyPassword(currentPassword, rows[0].password_hash))) {
    throw AppError.validation('Your current password is incorrect', { currentPassword: ['Incorrect password'] });
  }
  if (await verifyPassword(newPassword, rows[0].password_hash)) {
    throw AppError.validation('Choose a password different from your current one', { newPassword: ['Must be different from the current password'] });
  }
  const passwordHash = await hashPassword(newPassword);
  const keep = currentRefreshToken ? hashToken(currentRefreshToken) : null;
  await withTransaction(async (client) => {
    await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = now()
        WHERE user_id = $1 AND revoked_at IS NULL AND ($2::char(64) IS NULL OR token_hash <> $2)`,
      [userId, keep],
    );
    // Any outstanding reset links are no longer needed.
    await client.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId]);
  });
}

export async function getCurrentUser(userId: string) {
  const { rows } = await db().query(
    `SELECT u.id, u.email, u.full_name, u.role, u.status, u.onboarding_completed, u.last_login_at, u.created_at,
            p.avatar_url, p.home_city, p.bio, p.travel_personality, p.dream_destination,
            pr.interests, pr.preferred_budget, pr.travel_mood, pr.travel_pace
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN preferences pr ON pr.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) throw AppError.notFound('User not found');
  return {
    user: toPublicUser(r),
    profile: {
      avatar: avatarFromDb(r.avatar_url),
      homeCity: r.home_city,
      bio: r.bio,
      travelPersonality: r.travel_personality,
      dreamDestination: r.dream_destination,
    },
    preferences: {
      interests: r.interests ?? [],
      preferredBudget: r.preferred_budget,
      travelMood: r.travel_mood,
      travelPace: r.travel_pace,
    },
  };
}
