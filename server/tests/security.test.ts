/**
 * Phase 14 security sweep. Probes every route for:
 * - sign-in required (401 without a token, 401 with a forged/expired one)
 * - admin-only (403 for travellers on every /api/admin route)
 * - malformed ids → 400/404, never a 500
 * - IDOR: another traveller can't read or change your data (404/403, data unchanged)
 * - headers, CORS, body limits, and no secrets/hashes in any response
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { env } from '../src/config/env.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock('../src/services/ai/gemini.client.js', () => ({ generateText, isGeminiConfigured: () => true }));

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const MISSING = '00000000-0000-4000-8000-000000000000';
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Route = [Method, string, Record<string, unknown>?];

function call(method: Method, path: string, token?: string, body?: Record<string, unknown>) {
  let r = request(app)[method](path);
  if (token) r = r.set(auth(token));
  return body ? r.send(body) : r;
}

async function day(offset: number) {
  const { rows } = await db.query<{ d: string }>(`SELECT (CURRENT_DATE + $1::int)::text AS d`, [offset]);
  return rows[0].d;
}

// ---------------------------------------------------------------- route table
/** Routes that need a signed-in user. `:id` / `:userId` are replaced per probe. */
const PROTECTED: Route[] = [
  ['get', '/api/auth/me'],
  ['put', '/api/auth/password', { currentPassword: 'Wander2026', newPassword: 'Wander2027' }],
  ['get', '/api/profile'],
  ['put', '/api/profile', { fullName: 'X Y' }],
  ['put', '/api/profile/preferences', {}],
  ['post', '/api/profile/onboarding', {}],
  ['get', '/api/dashboard'],
  ['get', '/api/destinations/favorites'],
  ['post', '/api/destinations/favorites/:id'],
  ['delete', '/api/destinations/favorites/:id'],
  ['post', '/api/trips', {}],
  ['get', '/api/trips'],
  ['get', '/api/trips/:id'],
  ['put', '/api/trips/:id', { title: 'x' }],
  ['delete', '/api/trips/:id'],
  ['post', '/api/trips/:id/itinerary/generate'],
  ['get', '/api/trips/:id/itinerary'],
  ['put', '/api/trips/:id/itinerary', {}],
  ['get', '/api/trips/:id/budget'],
  ['put', '/api/trips/:id/budget', {}],
  ['get', '/api/trips/:id/expenses'],
  ['post', '/api/trips/:id/expenses', { category: 'food', amount: 10 }],
  ['get', '/api/trips/:id/packing'],
  ['post', '/api/trips/:id/packing', { category: 'other', name: 'x' }],
  ['post', '/api/trips/:id/packing/generate'],
  ['put', '/api/expenses/:id', { amount: 5 }],
  ['delete', '/api/expenses/:id'],
  ['put', '/api/packing/:id', { isPacked: true }],
  ['delete', '/api/packing/:id'],
  ['get', '/api/saved-trips'],
  ['post', '/api/saved-trips', { tripId: MISSING }],
  ['delete', '/api/saved-trips/:id'],
  ['post', '/api/ai/generate-itinerary', { tripId: MISSING }],
  ['post', '/api/ai/chat', { message: 'hi' }],
  ['get', '/api/ai/sessions'],
  ['get', '/api/ai/sessions/:id/messages'],
  ['patch', '/api/ai/sessions/:id', { title: 'x' }],
  ['delete', '/api/ai/sessions/:id'],
  ['post', '/api/feedback', {}],
  ['get', '/api/feedback'],
  ['get', '/api/journal'],
  ['post', '/api/journal', {}],
  ['get', '/api/journal/:id'],
  ['put', '/api/journal/:id', { title: 'xyz' }],
  ['delete', '/api/journal/:id'],
  ['get', '/api/community/posts'],
  ['post', '/api/community/posts', {}],
  ['get', '/api/community/posts/:id'],
  ['put', '/api/community/posts/:id', { title: 'xyz' }],
  ['delete', '/api/community/posts/:id'],
  ['post', '/api/community/posts/:id/like'],
  ['delete', '/api/community/posts/:id/like'],
  ['post', '/api/community/posts/:id/comments', { content: 'hello there' }],
  ['put', '/api/community/comments/:id', { content: 'hello there' }],
  ['delete', '/api/community/comments/:id'],
  ['post', '/api/community/reports', {}],
  ['get', '/api/community/blocks'],
  ['post', '/api/community/blocks/:id'],
  ['delete', '/api/community/blocks/:id'],
  ['get', '/api/circles'],
  ['get', '/api/circles/mine'],
  ['post', '/api/circles', {}],
  ['get', '/api/circles/:id'],
  ['put', '/api/circles/:id', { title: 'xyz' }],
  ['put', '/api/circles/:id/status', { status: 'closed' }],
  ['post', '/api/circles/:id/join'],
  ['delete', '/api/circles/:id/join'],
  ['delete', '/api/circles/:id/members/:id'],
];

const ADMIN: Route[] = [
  ['get', '/api/admin/dashboard'],
  ['get', '/api/admin/analytics'],
  ['get', '/api/admin/settings'],
  ['get', '/api/admin/activity-logs'],
  ['get', '/api/admin/users'],
  ['get', '/api/admin/users/:id'],
  ['put', '/api/admin/users/:id/status', { status: 'suspended' }],
  ['put', '/api/admin/users/:id/role', { role: 'admin' }],
  ['get', '/api/admin/trips'],
  ['get', '/api/admin/destinations'],
  ['get', '/api/admin/destinations/:id'],
  ['post', '/api/admin/destinations', {}],
  ['put', '/api/admin/destinations/:id', {}],
  ['delete', '/api/admin/destinations/:id'],
  ['get', '/api/admin/categories'],
  ['post', '/api/admin/categories', {}],
  ['put', '/api/admin/categories/:id', {}],
  ['delete', '/api/admin/categories/:id'],
  ['get', '/api/admin/recommendations'],
  ['post', '/api/admin/recommendations', {}],
  ['put', '/api/admin/recommendations/:id', {}],
  ['delete', '/api/admin/recommendations/:id'],
  ['get', '/api/admin/feedback'],
  ['put', '/api/admin/feedback/:id', { status: 'reviewed' }],
  ['get', '/api/admin/reports'],
  ['put', '/api/admin/reports/:id', { status: 'dismissed' }],
  ['get', '/api/admin/community/posts'],
  ['put', '/api/admin/community/posts/:id/status', { status: 'hidden' }],
  ['put', '/api/admin/community/comments/:id/status', { status: 'hidden' }],
  ['get', '/api/admin/circles'],
  ['put', '/api/admin/circles/:id/status', { status: 'removed' }],
];

const fill = (path: string, id: string) => path.replaceAll(':id', id);
const hasId = (path: string) => path.includes(':id');

let traveller: Awaited<ReturnType<typeof createUser>>;
let admin: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  await resetTestData();
  traveller = await createUser(app);
  admin = await createUser(app);
  await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [admin.id]);
});
afterAll(closePool);

// ---------------------------------------------------------------- authentication
describe('authentication is required', () => {
  it.each(PROTECTED.concat(ADMIN))('%s %s → 401 without a token', async (method, path, body) => {
    const res = await call(method, fill(path, MISSING), undefined, body);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('rejects forged, expired and malformed tokens', async () => {
    const forged = jwt.sign({ sub: traveller.id, role: 'admin', type: 'access' }, 'not-the-real-secret-at-all-0123456789');
    const expired = jwt.sign({ sub: traveller.id, role: 'user', type: 'access' }, env.JWT_ACCESS_SECRET!, { expiresIn: -10 });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: traveller.id })).toString('base64url')}.`;
    for (const token of [forged, expired, none, 'garbage', '']) {
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status, `token ${token.slice(0, 12)}`).toBe(401);
    }
  });

  it('a traveller token never unlocks admin routes, even with a role claim', async () => {
    for (const [method, path, body] of ADMIN) {
      const res = await call(method, fill(path, MISSING), traveller.token, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });
});

// ---------------------------------------------------------------- malformed ids
describe('malformed ids', () => {
  const withIds = PROTECTED.filter(([, p]) => hasId(p));
  const adminWithIds = ADMIN.filter(([, p]) => hasId(p));
  const BAD = ["not-a-uuid", "1' OR '1'='1", '%00', '..%2F..%2Fetc'];

  it.each(withIds)('%s %s → 400/404 (never 500)', async (method, path, body) => {
    for (const bad of BAD) {
      const res = await call(method, fill(path, bad), traveller.token, body);
      expect([400, 404], `${bad} → ${res.status}`).toContain(res.status);
    }
  });

  it.each(adminWithIds)('admin %s %s → 400/404 (never 500)', async (method, path, body) => {
    for (const bad of BAD) {
      const res = await call(method, fill(path, bad), admin.token, body);
      expect([400, 404], `${bad} → ${res.status}`).toContain(res.status);
    }
  });

  it('destination lookup by slug tolerates junk', async () => {
    for (const bad of ["x' OR 1=1 --", '%27', 'a'.repeat(500)]) {
      expect([400, 404]).toContain((await request(app).get(`/api/destinations/${bad}`)).status);
    }
  });
});

// ---------------------------------------------------------------- IDOR
describe("one traveller can't touch another's data", () => {
  it('trips, budget, expenses, packing, saved trips, itinerary', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    const trip = await call('post', '/api/trips', a.token, { destinationName: 'Hampi', durationDays: 3, totalBudget: 9000, travelStyle: 'cultural' });
    expect(trip.status).toBe(201);
    const tripId = trip.body.data.id as string;
    const exp = await call('post', `/api/trips/${tripId}/expenses`, a.token, { category: 'food', amount: 250 });
    expect(exp.status).toBe(201);
    const item = await call('post', `/api/trips/${tripId}/packing`, a.token, { category: 'documents', name: 'ID card' });
    expect(item.status).toBe(201);
    const saved = await call('post', '/api/saved-trips', a.token, { tripId });
    expect(saved.status).toBe(201);

    const probes: Route[] = [
      ['get', `/api/trips/${tripId}`],
      ['put', `/api/trips/${tripId}`, { title: 'Pwned' }],
      ['delete', `/api/trips/${tripId}`],
      ['post', `/api/trips/${tripId}/itinerary/generate`],
      ['post', '/api/ai/generate-itinerary', { tripId }],
      ['get', `/api/trips/${tripId}/itinerary`],
      ['get', `/api/trips/${tripId}/budget`],
      ['put', `/api/trips/${tripId}/budget`, { food: 100 }],
      ['get', `/api/trips/${tripId}/expenses`],
      ['post', `/api/trips/${tripId}/expenses`, { category: 'food', amount: 1 }],
      ['put', `/api/expenses/${exp.body.data.id}`, { amount: 1 }],
      ['delete', `/api/expenses/${exp.body.data.id}`],
      ['get', `/api/trips/${tripId}/packing`],
      ['post', `/api/trips/${tripId}/packing`, { category: 'other', name: 'x' }],
      ['post', `/api/trips/${tripId}/packing/generate`],
      ['put', `/api/packing/${item.body.data.id}`, { isPacked: true }],
      ['delete', `/api/packing/${item.body.data.id}`],
      ['post', '/api/saved-trips', { tripId }],
      ['delete', `/api/saved-trips/${saved.body.data.id}`],
      ['delete', `/api/saved-trips/${tripId}`],
      ['post', '/api/journal', { title: 'Mine now', content: 'Linking a trip that is not mine.', tripId }],
      ['post', '/api/ai/chat', { message: 'Tell me about this trip', tripId }],
    ];
    for (const [method, path, body] of probes) {
      const res = await call(method, path, b.token, body);
      expect([400, 403, 404], `${method} ${path} → ${res.status}`).toContain(res.status);
    }
    expect(generateText).not.toHaveBeenCalled();

    // Nothing changed for A.
    const after = await call('get', `/api/trips/${tripId}`, a.token);
    expect(after.status).toBe(200);
    expect(after.body.data.title).toBe(trip.body.data.title);
    expect((await call('get', `/api/trips/${tripId}/expenses`, a.token)).body.data.expenses ?? (await call('get', `/api/trips/${tripId}/expenses`, a.token)).body.data).toHaveLength(1);
    expect((await call('get', `/api/trips/${tripId}/packing`, a.token)).status).toBe(200);
    expect((await call('get', '/api/saved-trips', a.token)).body.data).toHaveLength(1);
    expect((await call('get', '/api/trips', b.token)).body.data).toHaveLength(0);
    expect((await call('get', '/api/saved-trips', b.token)).body.data).toHaveLength(0);
  });

  it('chat sessions', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    const { rows } = await db.query<{ id: string }>(`INSERT INTO chat_sessions (user_id, title) VALUES ($1, 'Private chat') RETURNING id`, [a.id]);
    const sid = rows[0].id;
    for (const [method, path, body] of [
      ['get', `/api/ai/sessions/${sid}/messages`],
      ['patch', `/api/ai/sessions/${sid}`, { title: 'Pwned' }],
      ['delete', `/api/ai/sessions/${sid}`],
      ['post', '/api/ai/chat', { sessionId: sid, message: 'hi' }],
    ] as Route[]) {
      const res = await call(method, path, b.token, body);
      expect([403, 404], `${method} ${path} → ${res.status}`).toContain(res.status);
    }
    expect(generateText).not.toHaveBeenCalled();
    expect((await call('get', '/api/ai/sessions', b.token)).body.data).toHaveLength(0);
    const still = await db.query(`SELECT title FROM chat_sessions WHERE id = $1`, [sid]);
    expect(still.rows[0].title).toBe('Private chat');
  });

  it('journal, posts, comments and circles', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    const entry = await call('post', '/api/journal', a.token, { title: 'Private diary', content: 'Only for me to read.' });
    const post = await call('post', '/api/community/posts', a.token, { title: 'Hampi tips', content: 'Rent a bicycle, start early.', tags: [] });
    const comment = await call('post', `/api/community/posts/${post.body.data.id}/comments`, a.token, { content: 'Also carry water' });
    const circle = await call('post', '/api/circles', a.token, {
      title: 'Sunrise walk', description: 'An easy sunrise walk together.', interest: 'photography', city: 'Hampi', activityDate: await day(5), meetingPoint: 'Virupaksha Temple gate',
    });
    expect([entry.status, post.status, comment.status, circle.status]).toEqual([201, 201, 201, 201]);
    const cid = circle.body.data.id as string;

    for (const [method, path, body] of [
      ['get', `/api/journal/${entry.body.data.id}`],
      ['put', `/api/journal/${entry.body.data.id}`, { title: 'Pwned' }],
      ['delete', `/api/journal/${entry.body.data.id}`],
      ['put', `/api/community/posts/${post.body.data.id}`, { title: 'Pwned' }],
      ['delete', `/api/community/posts/${post.body.data.id}`],
      ['put', `/api/community/comments/${comment.body.data.id}`, { content: 'Pwned!!' }],
      ['delete', `/api/community/comments/${comment.body.data.id}`],
      ['put', `/api/circles/${cid}`, { title: 'Pwned' }],
      ['put', `/api/circles/${cid}/status`, { status: 'cancelled' }],
      ['delete', `/api/circles/${cid}/members/${a.id}`],
    ] as Route[]) {
      const res = await call(method, path, b.token, body);
      expect([403, 404], `${method} ${path} → ${res.status}`).toContain(res.status);
    }

    // Non-members don't see the meeting point or members.
    const view = await call('get', `/api/circles/${cid}`, b.token);
    expect(view.body.data.meetingPoint).toBeNull();
    expect(view.body.data.members).toBeNull();
    expect((await call('get', '/api/journal', b.token)).body.data).toHaveLength(0);

    expect((await call('get', `/api/journal/${entry.body.data.id}`, a.token)).body.data.title).toBe('Private diary');
    expect((await call('get', `/api/community/posts/${post.body.data.id}`, a.token)).body.data.title).toBe('Hampi tips');
    expect((await call('get', `/api/circles/${cid}`, a.token)).body.data.status).toBe('open');
  });
});

// ---------------------------------------------------------------- privacy of responses
describe('responses never leak secrets', () => {
  it('no password hashes, token hashes or emails of other people', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    const post = await call('post', '/api/community/posts', a.token, { title: 'Hello world', content: 'First post from me here.', tags: [] });
    await call('post', `/api/community/posts/${post.body.data.id}/comments`, b.token, { content: 'Welcome aboard' });

    const bodies = [
      (await call('get', '/api/auth/me', a.token)).text,
      (await call('get', '/api/profile', a.token)).text,
      (await call('get', '/api/community/posts', b.token)).text,
      (await call('get', `/api/community/posts/${post.body.data.id}`, b.token)).text,
      (await call('get', '/api/admin/users', admin.token)).text,
      (await call('get', `/api/admin/users/${a.id}`, admin.token)).text,
      (await call('post', '/api/auth/login', undefined, { email: a.email, password: 'Wander2026' })).text,
    ];
    for (const text of bodies) {
      expect(text).not.toMatch(/password_?hash|token_?hash|\$2[aby]\$/i);
    }
    // Community responses show another traveller without their email.
    expect(bodies[2]).not.toContain(a.email);
    expect(bodies[3]).not.toContain(b.email);
  });

  it('error responses carry no stack traces or SQL', async () => {
    const res = await request(app).get('/api/trips/not-a-uuid').set(auth(traveller.token));
    const missing = await request(app).get('/api/nope');
    for (const r of [res, missing]) {
      expect(r.text).not.toMatch(/at \w+ \(|node_modules|SELECT |syntax error/i);
    }
  });
});

// ---------------------------------------------------------------- HTTP hardening
describe('HTTP hardening', () => {
  it('sets Helmet security headers and hides Express', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('CORS only allows the SAFAR client origin', async () => {
    const good = await request(app).options('/api/auth/login').set('Origin', env.CLIENT_URL).set('Access-Control-Request-Method', 'POST');
    expect(good.headers['access-control-allow-origin']).toBe(env.CLIENT_URL);
    expect(good.headers['access-control-allow-credentials']).toBe('true');
    // A fixed allow-origin is always the SAFAR client, never echoed back — so browsers block any other site.
    const evil = await request(app).options('/api/auth/login').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
    expect(evil.headers['access-control-allow-origin']).toBe(env.CLIENT_URL);
    const evilGet = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(evilGet.headers['access-control-allow-origin']).not.toBe('https://evil.example');
    expect(evilGet.headers['access-control-allow-origin']).not.toBe('*');
  });

  it('refresh cookie is HttpOnly, SameSite=Strict and scoped to /api/auth', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: traveller.email, password: 'Wander2026' });
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('safar_rt='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    // The access token is in the body, never in a cookie.
    expect(res.headers['set-cookie']!.length).toBe(1);
  });

  it('rejects oversized and malformed bodies with a 4xx', async () => {
    const big = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(1_100_000) }));
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BAD_JSON');
  });

  it('stores HTML/script text verbatim (rendered as text by the client, never executed)', async () => {
    const payload = '<img src=x onerror=alert(1)><script>alert("xss")</script>';
    const res = await call('post', '/api/community/posts', traveller.token, { title: payload.slice(0, 40), content: payload, tags: [] });
    expect(res.status).toBe(201);
    const got = await call('get', `/api/community/posts/${res.body.data.id}`, traveller.token);
    expect(got.body.data.content).toBe(payload);
    expect(got.headers['content-type']).toMatch(/application\/json/);
  });

  it('mass-assignment: extra fields like role/userId are ignored', async () => {
    const reg = await request(app).post('/api/auth/register').send({ fullName: 'Sneaky Person', email: `sneaky_${Date.now()}@example.com`, password: 'Wander2026', role: 'admin', status: 'active' });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('user');
    const prof = await call('put', '/api/profile', reg.body.data.accessToken, { fullName: 'Sneaky Person', role: 'admin' });
    expect([200, 400]).toContain(prof.status);
    const { rows } = await db.query(`SELECT role FROM users WHERE id = $1`, [reg.body.data.user.id]);
    expect(rows[0].role).toBe('user');
    const other = await createUser(app);
    const trip = await call('post', '/api/trips', reg.body.data.accessToken, { destinationName: 'Goa', durationDays: 2, totalBudget: 5000, travelStyle: 'peaceful', userId: other.id });
    expect(trip.status).toBe(201);
    expect((await call('get', '/api/trips', other.token)).body.data).toHaveLength(0);
  });
});
