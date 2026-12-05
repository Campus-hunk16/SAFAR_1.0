import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { requireAuth, requireRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { generateOpaqueToken, hashToken, signAccessToken } from '../src/utils/tokens.js';
import { closePool, resetTestData } from './helpers/db.js';

const app = createApp();
const db = pool!;

const VALID = { fullName: 'Asha Traveller', email: 'asha@example.com', password: 'Wander2026' };

function refreshCookie(res: request.Response): string | undefined {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return cookies.find((c) => c.startsWith('safar_rt='));
}
function cookieValue(setCookie: string) {
  return setCookie.split(';')[0]; // "safar_rt=<token>"
}

async function registerUser(body = VALID) {
  const res = await request(app).post('/api/auth/register').send(body);
  expect(res.status).toBe(201);
  return { res, accessToken: res.body.data.accessToken as string, cookie: cookieValue(refreshCookie(res)!) };
}

beforeEach(resetTestData);
afterAll(closePool);

describe('POST /api/auth/register', () => {
  it('creates a user, returns an access token and sets a secure refresh cookie', async () => {
    const { res } = await registerUser();
    expect(res.body.data.user).toMatchObject({
      email: 'asha@example.com',
      fullName: 'Asha Traveller',
      role: 'user',
      onboardingCompleted: false,
    });
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    const cookie = refreshCookie(res)!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);

    const profile = await db.query('SELECT 1 FROM user_profiles p JOIN preferences pr USING (user_id)');
    expect(profile.rowCount).toBe(1);
  });

  it('never returns the password or its hash', async () => {
    const { res } = await registerUser();
    const body = JSON.stringify(res.body);
    expect(body).not.toContain('Wander2026');
    expect(body).not.toMatch(/password/i);
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    await registerUser();
    const { rows } = await db.query('SELECT password_hash FROM users');
    expect(rows[0].password_hash).toMatch(/^\$2b\$/);
  });

  it('normalises email to lowercase', async () => {
    await registerUser({ ...VALID, email: '  Asha@Example.COM ' });
    const { rows } = await db.query('SELECT email FROM users');
    expect(rows[0].email).toBe('asha@example.com');
  });

  it('rejects a duplicate email (case-insensitive) with 409', async () => {
    await registerUser();
    const res = await request(app).post('/api/auth/register').send({ ...VALID, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects an invalid email with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...VALID, email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.email).toBeDefined();
  });

  it.each([
    ['too short', 'Ab1'],
    ['no uppercase', 'wander2026'],
    ['no lowercase', 'WANDER2026'],
    ['no number', 'WanderLust'],
  ])('rejects a weak password (%s)', async (_label, password) => {
    const res = await request(app).post('/api/auth/register').send({ ...VALID, password });
    expect(res.status).toBe(400);
    expect(res.body.error.details.password).toBeDefined();
  });

  it('ignores attempts to self-assign the admin role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...VALID, role: 'admin', status: 'active', onboardingCompleted: true });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('user');
    const { rows } = await db.query('SELECT role, onboarding_completed FROM users');
    expect(rows[0]).toEqual({ role: 'user', onboarding_completed: false });
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await registerUser();
  });

  it('logs in with correct credentials and updates last_login_at', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: VALID.email, password: VALID.password });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(VALID.email);
    expect(refreshCookie(res)).toBeDefined();
    const { rows } = await db.query('SELECT last_login_at FROM users');
    expect(rows[0].last_login_at).not.toBeNull();
  });

  it('rejects a wrong password with a generic message', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: VALID.email, password: 'Wrong2026' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' });
  });

  it('gives the same response for an unknown email (no account discovery)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong2026' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' });
  });

  it('blocks suspended accounts', async () => {
    await db.query(`UPDATE users SET status = 'suspended'`);
    const res = await request(app).post('/api/auth/login').send({ email: VALID.email, password: VALID.password });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});

describe('protected routes: GET /api/auth/me', () => {
  it('returns the user with profile and preferences for a valid token', async () => {
    const { accessToken } = await registerUser();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(VALID.email);
    expect(res.body.data.profile).toHaveProperty('travelPersonality', null);
    expect(res.body.data.preferences.interests).toEqual([]);
  });

  it('rejects requests without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a malformed token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects a token signed with a different secret', async () => {
    const { res: reg } = await registerUser();
    const forged = jwt.sign({ role: 'admin' }, 'attacker-secret-attacker-secret-attacker', {
      subject: reg.body.data.user.id,
      issuer: 'safar-api',
      audience: 'safar-client',
    });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects an "alg: none" unsigned token', async () => {
    const { res: reg } = await registerUser();
    const unsigned = jwt.sign({ role: 'admin', sub: reg.body.data.user.id }, '', { algorithm: 'none' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${unsigned}`);
    expect(res.status).toBe(401);
  });

  it('rejects an expired token with TOKEN_EXPIRED', async () => {
    const { res: reg } = await registerUser();
    const expired = jwt.sign(
      { role: 'user', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_ACCESS_SECRET!,
      { subject: reg.body.data.user.id, issuer: 'safar-api', audience: 'safar-client' },
    );
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rejects a valid token once the account is suspended', async () => {
    const { accessToken } = await registerUser();
    await db.query(`UPDATE users SET status = 'suspended'`);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('rejects a token for a deleted user', async () => {
    const { accessToken } = await registerUser();
    await db.query('DELETE FROM users');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
  });
});

describe('refresh token rotation', () => {
  it('issues a new access token and rotates the cookie', async () => {
    const { cookie } = await registerUser();
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    const next = cookieValue(refreshCookie(res)!);
    expect(next).not.toBe(cookie);

    const { rows } = await db.query('SELECT revoked_at, replaced_by FROM refresh_tokens ORDER BY created_at');
    expect(rows[0].revoked_at).not.toBeNull();
    expect(rows[0].replaced_by).not.toBeNull();
    expect(rows[1].revoked_at).toBeNull();
  });

  it('rejects refresh without a cookie', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('rejects an unknown refresh token', async () => {
    const res = await request(app).post('/api/auth/refresh').set('Cookie', 'safar_rt=made-up-token');
    expect(res.status).toBe(401);
  });

  it('detects reuse of an old token and revokes every session', async () => {
    const { cookie: first } = await registerUser();
    const r1 = await request(app).post('/api/auth/refresh').set('Cookie', first);
    const second = cookieValue(refreshCookie(r1)!);

    // Pretend the first token was rotated a minute ago (outside the race grace window).
    await db.query(`UPDATE refresh_tokens SET revoked_at = now() - interval '1 minute' WHERE replaced_by IS NOT NULL`);

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', first);
    expect(reuse.status).toBe(401);

    // The legitimate newer token is now revoked too.
    const after = await request(app).post('/api/auth/refresh').set('Cookie', second);
    expect(after.status).toBe(401);
  });

  it('rejects an expired refresh token', async () => {
    const { cookie } = await registerUser();
    await db.query(`UPDATE refresh_tokens SET expires_at = now() - interval '1 second'`);
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(401);
  });

  it('stores only a hash of the refresh token', async () => {
    const { cookie } = await registerUser();
    const raw = cookie.split('=')[1];
    const { rows } = await db.query('SELECT token_hash FROM refresh_tokens');
    expect(rows[0].token_hash).not.toBe(raw);
    expect(rows[0].token_hash).toBe(hashToken(raw));
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const { cookie } = await registerUser();
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(refreshCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);

    const again = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(again.status).toBe(401);
  });

  it('succeeds even without a cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
  });
});

describe('password reset', () => {
  async function createResetToken(email = VALID.email) {
    const raw = generateOpaqueToken();
    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       SELECT id, $2, now() + interval '30 minutes' FROM users WHERE email = $1`,
      [email, hashToken(raw)],
    );
    return raw;
  }

  it('responds identically for known and unknown emails', async () => {
    await registerUser();
    const known = await request(app).post('/api/auth/forgot-password').send({ email: VALID.email });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    const { rows } = await db.query('SELECT count(*)::int n FROM password_reset_tokens');
    expect(rows[0].n).toBe(1);
  });

  it('resets the password, signs out all sessions and allows login with the new password', async () => {
    const { cookie } = await registerUser();
    const token = await createResetToken();

    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'NewPath2027' });
    expect(res.status).toBe(200);

    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect(
      (await request(app).post('/api/auth/login').send({ email: VALID.email, password: VALID.password })).status,
    ).toBe(401);
    expect(
      (await request(app).post('/api/auth/login').send({ email: VALID.email, password: 'NewPath2027' })).status,
    ).toBe(200);
  });

  it('does not allow a reset token to be used twice', async () => {
    await registerUser();
    const token = await createResetToken();
    await request(app).post('/api/auth/reset-password').send({ token, password: 'NewPath2027' });
    const second = await request(app).post('/api/auth/reset-password').send({ token, password: 'Another2028' });
    expect(second.status).toBe(400);
    expect(second.body.error.code).toBe('INVALID_RESET_TOKEN');
  });

  it('rejects an expired reset token', async () => {
    await registerUser();
    const token = await createResetToken();
    await db.query(`UPDATE password_reset_tokens SET expires_at = now() - interval '1 second'`);
    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'NewPath2027' });
    expect(res.status).toBe(400);
  });

  it('enforces the password policy on reset', async () => {
    await registerUser();
    const token = await createResetToken();
    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'weak' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('role-based authorization middleware', () => {
  const guarded = express();
  guarded.get('/admin-only', requireAuth, requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  guarded.use(errorHandler);

  it('blocks a normal user with 403', async () => {
    const { res: reg } = await registerUser();
    const token = reg.body.data.accessToken;
    const res = await request(guarded).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('does not trust the role claim inside the token', async () => {
    const { res: reg } = await registerUser();
    // Validly signed token claiming admin, but the database says "user".
    const token = signAccessToken(reg.body.data.user.id, 'admin');
    const res = await request(guarded).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('allows a real admin', async () => {
    const { res: reg } = await registerUser();
    await db.query(`UPDATE users SET role = 'admin'`);
    const res = await request(guarded)
      .get('/admin-only')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`);
    expect(res.status).toBe(200);
  });

  it('returns 401 without a token', async () => {
    const res = await request(guarded).get('/admin-only');
    expect(res.status).toBe(401);
  });
});

describe('rate limiting', () => {
  it('limits repeated login attempts with 429', async () => {
    const strictApp = createApp({ authRateLimit: 3 });
    const attempt = () =>
      request(strictApp).post('/api/auth/login').send({ email: 'x@example.com', password: 'Wrong2026' });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
