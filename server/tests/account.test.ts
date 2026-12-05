import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const newTrip = async (token: string, name = 'Udaipur') =>
  (await request(app).post('/api/trips').set(auth(token)).send({ destinationName: name, totalBudget: 5000, durationDays: 2 })).body.data.id as string;

function refreshCookie(res: request.Response) {
  const c = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((x) => x.startsWith('safar_rt='));
  return c?.split(';')[0];
}

beforeEach(resetTestData);
afterAll(closePool);

describe('saved trips', () => {
  it('saves (idempotently), lists, flags and unsaves own trips', async () => {
    const { token } = await createUser(app);
    const a = await newTrip(token, 'Udaipur');
    const b = await newTrip(token, 'Goa');

    const first = await request(app).post('/api/saved-trips').set(auth(token)).send({ tripId: a });
    expect(first.status).toBe(201);
    const again = await request(app).post('/api/saved-trips').set(auth(token)).send({ tripId: a });
    expect(again.body.data.id).toBe(first.body.data.id);

    const list = (await request(app).get('/api/saved-trips').set(auth(token))).body.data;
    expect(list.map((t: { destinationName: string }) => t.destinationName)).toEqual(['Udaipur']);
    expect(list[0]).toMatchObject({ id: a, isSaved: true, savedId: first.body.data.id });

    expect((await request(app).get(`/api/trips/${a}`).set(auth(token))).body.data.isSaved).toBe(true);
    expect((await request(app).get(`/api/trips/${b}`).set(auth(token))).body.data.isSaved).toBe(false);

    const savedOnly = (await request(app).get('/api/trips?saved=true').set(auth(token))).body.data;
    expect(savedOnly.map((t: { id: string }) => t.id)).toEqual([a]);
    const notSaved = (await request(app).get('/api/trips?saved=false').set(auth(token))).body.data;
    expect(notSaved.map((t: { id: string }) => t.id)).toEqual([b]);

    // Unsave by trip id (or bookmark id).
    expect((await request(app).delete(`/api/saved-trips/${a}`).set(auth(token))).status).toBe(200);
    expect((await request(app).delete(`/api/saved-trips/${a}`).set(auth(token))).status).toBe(404);
    expect((await request(app).get('/api/saved-trips').set(auth(token))).body.data).toEqual([]);
  });

  it("cannot bookmark, see or remove another user's trips", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const trip = await newTrip(owner.token);
    const saved = (await request(app).post('/api/saved-trips').set(auth(owner.token)).send({ tripId: trip })).body.data;

    expect((await request(app).post('/api/saved-trips').set(auth(intruder.token)).send({ tripId: trip })).status).toBe(404);
    expect((await request(app).get('/api/saved-trips').set(auth(intruder.token))).body.data).toEqual([]);
    expect((await request(app).delete(`/api/saved-trips/${saved.id}`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).delete(`/api/saved-trips/${trip}`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).get('/api/saved-trips').set(auth(owner.token))).body.data).toHaveLength(1);
  });

  it('validates input and requires auth', async () => {
    const { token } = await createUser(app);
    expect((await request(app).post('/api/saved-trips').set(auth(token)).send({ tripId: 'nope' })).status).toBe(400);
    expect((await request(app).get('/api/saved-trips')).status).toBe(401);
  });
});

describe('PUT /api/auth/password', () => {
  async function registerWithCookie() {
    const res = await request(app).post('/api/auth/register').send({ fullName: 'Pw Tester', email: 'pw@example.com', password: 'Wander2026' });
    return { token: res.body.data.accessToken as string, cookie: refreshCookie(res)! };
  }

  it('changes the password, keeps this session and signs out other sessions', async () => {
    const here = await registerWithCookie();
    const other = await request(app).post('/api/auth/login').send({ email: 'pw@example.com', password: 'Wander2026' });
    const otherCookie = refreshCookie(other)!;

    const res = await request(app)
      .put('/api/auth/password')
      .set(auth(here.token))
      .set('Cookie', here.cookie)
      .send({ currentPassword: 'Wander2026', newPassword: 'Journey2027' });
    expect(res.status).toBe(200);

    expect((await request(app).post('/api/auth/refresh').set('Cookie', here.cookie)).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', otherCookie)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'pw@example.com', password: 'Wander2026' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'pw@example.com', password: 'Journey2027' })).status).toBe(200);
  });

  it.each([
    ['a wrong current password', { currentPassword: 'Wrong2026', newPassword: 'Journey2027' }, 'currentPassword'],
    ['a weak new password', { currentPassword: 'Wander2026', newPassword: 'weak' }, 'newPassword'],
    ['the same password', { currentPassword: 'Wander2026', newPassword: 'Wander2026' }, 'newPassword'],
  ])('rejects %s', async (_label, body, field) => {
    const { token } = await registerWithCookie();
    const res = await request(app).put('/api/auth/password').set(auth(token)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details[field]).toBeDefined();
  });

  it('requires authentication', async () => {
    expect((await request(app).put('/api/auth/password').send({ currentPassword: 'a', newPassword: 'Journey2027' })).status).toBe(401);
  });
});

describe('built-in avatars', () => {
  it('sets, returns everywhere and clears an avatar', async () => {
    const { token, email } = await createUser(app);
    const res = await request(app).put('/api/profile').set(auth(token)).send({ avatar: 'mountain' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.avatar).toBe('mountain');
    expect(res.body.data.profile.avatar).toBe('mountain');
    expect((await db.query('SELECT avatar_url FROM user_profiles')).rows[0].avatar_url).toBe('avatar:mountain');

    // Login returns it in the user object too.
    const login = await request(app).post('/api/auth/login').send({ email, password: 'Wander2026' });
    expect(login.body.data.user.avatar).toBe('mountain');

    const cleared = await request(app).put('/api/profile').set(auth(token)).send({ avatar: null });
    expect(cleared.body.data.user.avatar).toBeNull();
  });

  it.each(['https://evil.example/x.png', 'javascript:alert(1)', 'dragon'])('rejects a non-built-in avatar: %s', async (avatar) => {
    const { token } = await createUser(app);
    expect((await request(app).put('/api/profile').set(auth(token)).send({ avatar })).status).toBe(400);
  });

  it('ignores unknown stored values instead of exposing them', async () => {
    const { token, id } = await createUser(app);
    await db.query(`UPDATE user_profiles SET avatar_url = 'https://old.example/pic.png' WHERE user_id = $1`, [id]);
    const me = await request(app).get('/api/auth/me').set(auth(token));
    expect(me.body.data.user.avatar).toBeNull();
  });
});
