import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createAdmin(name = 'Ada Admin') {
  const u = await createUser(app, { fullName: name });
  await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [u.id]);
  return u;
}
const logs = async () => (await db.query('SELECT action, entity_type, entity_id, admin_id FROM admin_activity_logs ORDER BY created_at')).rows;

const DEST = {
  name: 'Ziro Valley',
  city: 'Ziro',
  state: 'Arunachal Pradesh',
  country: 'India',
  shortDescription: 'Pine hills, rice fields and the Apatani way of life.',
  description: 'Ziro is a calm valley of paddy fields and pine-covered hills, known for its music festival and the Apatani community.',
  budgetLevel: 'moderate',
  estDailyBudgetMin: 1500,
  estDailyBudgetMax: 3500.5,
  bestTimeToVisit: 'March to October',
  attractions: ['Talley Valley', 'Hong village', 'Talley Valley'],
  personalities: ['peaceful_explorer'],
  interests: ['nature', 'culture'],
  travelStyles: ['peaceful'],
  images: [{ url: 'https://upload.wikimedia.org/example.jpg', alt: 'Rice fields in Ziro', credit: 'Someone · CC BY-SA 4.0' }],
};

beforeEach(async () => {
  await resetTestData();
  // Categories aren't linked to users, so the user reset doesn't clear them; start every test from an empty catalogue.
  await db.query('TRUNCATE destinations, destination_categories CASCADE');
});
afterAll(closePool);

describe('admin authorization', () => {
  const routes: [string, string][] = [
    ['get', '/api/admin/dashboard'],
    ['get', '/api/admin/analytics'],
    ['get', '/api/admin/settings'],
    ['get', '/api/admin/activity-logs'],
    ['get', '/api/admin/users'],
    ['get', '/api/admin/users/00000000-0000-4000-8000-000000000000'],
    ['put', '/api/admin/users/00000000-0000-4000-8000-000000000000/status'],
    ['put', '/api/admin/users/00000000-0000-4000-8000-000000000000/role'],
    ['get', '/api/admin/trips'],
    ['get', '/api/admin/destinations'],
    ['post', '/api/admin/destinations'],
    ['put', '/api/admin/destinations/00000000-0000-4000-8000-000000000000'],
    ['delete', '/api/admin/destinations/00000000-0000-4000-8000-000000000000'],
    ['get', '/api/admin/categories'],
    ['post', '/api/admin/categories'],
    ['delete', '/api/admin/categories/00000000-0000-4000-8000-000000000000'],
    ['get', '/api/admin/recommendations'],
    ['post', '/api/admin/recommendations'],
    ['get', '/api/admin/feedback'],
    ['put', '/api/admin/feedback/00000000-0000-4000-8000-000000000000'],
  ];

  it.each(routes)('%s %s → 401 without a token and 403 for a normal user', async (method, path) => {
    const { token } = await createUser(app);
    const call = (r: request.Test) => r.send({});
    expect((await call((request(app) as never as Record<string, (p: string) => request.Test>)[method](path))).status).toBe(401);
    expect((await call((request(app) as never as Record<string, (p: string) => request.Test>)[method](path).set(auth(token)))).status).toBe(403);
  });

  it("does not trust a token's role claim — the database decides", async () => {
    const admin = await createAdmin();
    await db.query(`UPDATE users SET role = 'user' WHERE id = $1`, [admin.id]);
    expect((await request(app).get('/api/admin/dashboard').set(auth(admin.token))).status).toBe(403);
  });

  it('suspended admins are locked out immediately', async () => {
    const admin = await createAdmin();
    await db.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [admin.id]);
    expect((await request(app).get('/api/admin/dashboard').set(auth(admin.token))).status).toBe(403);
  });
});

describe('dashboard, analytics, settings', () => {
  it('returns live counts and never exposes secrets', async () => {
    const admin = await createAdmin();
    const user = await createUser(app);
    await request(app).post('/api/trips').set(auth(user.token)).send({ destinationName: 'Goa', totalBudget: 9000, durationDays: 3 });
    await request(app).post('/api/feedback').set(auth(user.token)).send({ type: 'suggestion', rating: 4, subject: 'Dark mode', message: 'A dark theme would be lovely at night.' });

    const dash = (await request(app).get('/api/admin/dashboard').set(auth(admin.token))).body.data;
    expect(dash.stats).toMatchObject({ totalUsers: 2, totalTrips: 1, totalFeedback: 1, newFeedback: 1, averageRating: '4.0' });
    expect(dash.recentSignups).toHaveLength(2);

    const analytics = (await request(app).get('/api/admin/analytics').set(auth(admin.token))).body.data;
    expect(analytics.signupsByDay).toHaveLength(30);
    expect(analytics.signupsByDay.at(-1).count).toBe(2);
    expect(analytics.tripsByDay.at(-1).count).toBe(1);
    expect(analytics.topDestinations[0]).toEqual({ key: 'Goa', count: 1 });
    expect(analytics.tripBudgets).toEqual([{ key: '₹5,000 – ₹15,000', count: 1 }]);

    const settings = (await request(app).get('/api/admin/settings').set(auth(admin.token)));
    expect(settings.status).toBe(200);
    expect(settings.body.data.database.postgresVersion).toMatch(/^\d+/);
    expect(settings.body.data.database.migrations[0].filename).toBe('001_initial_schema.sql');
    const text = JSON.stringify(settings.body);
    expect(text).not.toContain(process.env.JWT_ACCESS_SECRET!);
    expect(text).not.toContain(process.env.GEMINI_API_KEY!);
    expect(text).not.toMatch(/password_hash|token_hash/);
  });
});

describe('user management', () => {
  it('lists, searches and filters users without ever exposing password hashes', async () => {
    const admin = await createAdmin();
    await createUser(app, { fullName: 'Priya Sharma' });
    await createUser(app, { fullName: 'Rohan Mehta' });
    const res = await request(app).get('/api/admin/users?q=priya').set(auth(admin.token));
    expect(res.body.data.map((u: { fullName: string }) => u.fullName)).toEqual(['Priya Sharma']);
    expect((await request(app).get('/api/admin/users?role=admin').set(auth(admin.token))).body.meta.total).toBe(1);
    const all = await request(app).get('/api/admin/users').set(auth(admin.token));
    expect(JSON.stringify(all.body)).not.toMatch(/password|\$2b\$/);
    const detail = await request(app).get(`/api/admin/users/${all.body.data[0].id}`).set(auth(admin.token));
    expect(detail.status).toBe(200);
    expect(JSON.stringify(detail.body)).not.toMatch(/password|\$2b\$|token/i);
  });

  it('suspends (signing the user out everywhere) and reactivates, with audit entries', async () => {
    const admin = await createAdmin();
    const victim = await request(app).post('/api/auth/register').send({ fullName: 'Sam', email: 'sam@example.com', password: 'Wander2026' });
    const victimId = victim.body.data.user.id;
    const cookie = ([] as string[]).concat(victim.headers['set-cookie']).find((c) => c.startsWith('safar_rt='))!.split(';')[0];

    const s = await request(app).put(`/api/admin/users/${victimId}/status`).set(auth(admin.token)).send({ status: 'suspended' });
    expect(s.body.data.status).toBe('suspended');
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'sam@example.com', password: 'Wander2026' })).status).toBe(403);

    await request(app).put(`/api/admin/users/${victimId}/status`).set(auth(admin.token)).send({ status: 'active' });
    expect((await request(app).post('/api/auth/login').send({ email: 'sam@example.com', password: 'Wander2026' })).status).toBe(200);
    expect((await logs()).map((l) => [l.action, l.entity_id, l.admin_id])).toEqual([
      ['user.suspend', victimId, admin.id],
      ['user.activate', victimId, admin.id],
    ]);
  });

  it('promotes and demotes, but never your own role/status or the last active admin', async () => {
    const admin = await createAdmin();
    const other = await createUser(app);

    expect((await request(app).put(`/api/admin/users/${admin.id}/role`).set(auth(admin.token)).send({ role: 'user' })).status).toBe(403);
    expect((await request(app).put(`/api/admin/users/${admin.id}/status`).set(auth(admin.token)).send({ status: 'suspended' })).status).toBe(403);

    const promoted = await request(app).put(`/api/admin/users/${other.id}/role`).set(auth(admin.token)).send({ role: 'admin' });
    expect(promoted.body.data.role).toBe('admin');
    // The new admin can now demote the original one (two admins exist)…
    expect((await request(app).put(`/api/admin/users/${admin.id}/role`).set(auth(other.token)).send({ role: 'user' })).status).toBe(200);
    // …but cannot be left with zero admins: suspend scenario — the remaining admin can't demote themselves either.
    expect((await request(app).put(`/api/admin/users/${other.id}/role`).set(auth(other.token)).send({ role: 'user' })).status).toBe(403);
    const { rows } = await db.query(`SELECT count(*)::int n FROM users WHERE role = 'admin'`);
    expect(rows[0].n).toBe(1);
  });

  it('can never leave SAFAR without an active admin', async () => {
    // The acting admin is always active and can't change their own role or status, so through the API at least
    // one active admin always remains. (The service also re-checks the active-admin count inside a locked
    // transaction as defence in depth.)
    const a = await createAdmin('Admin A');
    const b = await createAdmin('Admin B');
    await db.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [b.id]);
    expect((await request(app).put(`/api/admin/users/${b.id}/role`).set(auth(a.token)).send({ role: 'user' })).status).toBe(200);
    expect((await request(app).put(`/api/admin/users/${a.id}/role`).set(auth(a.token)).send({ role: 'user' })).status).toBe(403);
    expect((await request(app).put(`/api/admin/users/${a.id}/status`).set(auth(a.token)).send({ status: 'suspended' })).status).toBe(403);
    const { rows } = await db.query(`SELECT count(*)::int n FROM users WHERE role = 'admin' AND status = 'active'`);
    expect(rows[0].n).toBe(1);
  });

  it('validates role/status values and ids', async () => {
    const admin = await createAdmin();
    const u = await createUser(app);
    expect((await request(app).put(`/api/admin/users/${u.id}/role`).set(auth(admin.token)).send({ role: 'superadmin' })).status).toBe(400);
    expect((await request(app).put(`/api/admin/users/${u.id}/status`).set(auth(admin.token)).send({ status: 'banned' })).status).toBe(400);
    expect((await request(app).get('/api/admin/users/not-a-uuid').set(auth(admin.token))).status).toBe(400);
    expect((await request(app).get('/api/admin/users/00000000-0000-4000-8000-000000000000').set(auth(admin.token))).status).toBe(404);
  });

  it('lists all trips with owners (read-only)', async () => {
    const admin = await createAdmin();
    const u = await createUser(app, { fullName: 'Trip Owner' });
    await request(app).post('/api/trips').set(auth(u.token)).send({ destinationName: 'Hampi', totalBudget: 5000, durationDays: 2 });
    const res = await request(app).get('/api/admin/trips?q=owner').set(auth(admin.token));
    expect(res.body.data[0]).toMatchObject({ destinationName: 'Hampi', userName: 'Trip Owner', hasItinerary: false, status: 'upcoming' });
  });
});

describe('destination management', () => {
  it('creates (auto slug, deduped lists, images, categories), updates and deletes — all audited', async () => {
    const admin = await createAdmin();
    const cat = (await request(app).post('/api/admin/categories').set(auth(admin.token)).send({ name: 'Hidden Gems', icon: 'Gem' })).body.data;
    expect(cat).toMatchObject({ slug: 'hidden-gems', destinationCount: 0 });

    const created = await request(app).post('/api/admin/destinations').set(auth(admin.token)).send({ ...DEST, categoryIds: [cat.id] });
    expect(created.status).toBe(201);
    const d = created.body.data;
    expect(d).toMatchObject({ slug: 'ziro-valley', attractions: ['Talley Valley', 'Hong village'], estDailyBudgetMax: '3500.50', isPublished: true, categoryIds: [cat.id] });
    expect(d.images[0]).toEqual({ url: DEST.images[0].url, alt: DEST.images[0].alt, credit: DEST.images[0].credit });

    // Public catalogue sees it.
    expect((await request(app).get('/api/destinations/ziro-valley')).status).toBe(200);

    // A second one with the same name gets a unique slug.
    const dup = await request(app).post('/api/admin/destinations').set(auth(admin.token)).send(DEST);
    expect(dup.body.data.slug).toBe('ziro-valley-2');

    // Unpublish → hidden from the public, still visible to admins.
    const upd = await request(app).put(`/api/admin/destinations/${d.id}`).set(auth(admin.token)).send({ ...DEST, isPublished: false, images: [] });
    expect(upd.body.data).toMatchObject({ isPublished: false, images: [], slug: 'ziro-valley' });
    expect((await request(app).get('/api/destinations/ziro-valley')).status).toBe(404);
    expect((await request(app).get('/api/admin/destinations?published=false').set(auth(admin.token))).body.data.map((x: { id: string }) => x.id)).toEqual([d.id]);

    // Delete keeps trips (link cleared) and removes favourites.
    const u = await createUser(app);
    await db.query(`UPDATE destinations SET is_published = true WHERE id = $1`, [d.id]);
    const trip = (await request(app).post('/api/trips').set(auth(u.token)).send({ destinationId: d.id, destinationName: 'Ziro Valley', totalBudget: 5000, durationDays: 2 })).body.data;
    expect((await request(app).delete(`/api/admin/destinations/${d.id}`).set(auth(admin.token))).status).toBe(200);
    const after = (await request(app).get(`/api/trips/${trip.id}`).set(auth(u.token))).body.data;
    expect(after).toMatchObject({ destinationId: null, destinationName: 'Ziro Valley' });

    expect((await logs()).map((l) => l.action)).toEqual([
      'category.create',
      'destination.create',
      'destination.create',
      'destination.update',
      'destination.delete',
    ]);
  });

  it.each([
    ['an http (not https) image', { images: [{ url: 'http://example.com/x.jpg', alt: 'An image' }] }, 'images'],
    ['a javascript: image URL', { images: [{ url: 'javascript:alert(1)', alt: 'An image' }] }, 'images'],
    ['max budget below min', { estDailyBudgetMin: 5000, estDailyBudgetMax: 1000 }, 'estDailyBudgetMax'],
    ['an unknown personality', { personalities: ['pirate'] }, 'personalities'],
    ['a bad slug', { slug: 'Not A Slug!' }, 'slug'],
    ['a short description that is too short', { description: 'Too short' }, 'description'],
  ])('rejects %s', async (_label, patch, field) => {
    const admin = await createAdmin();
    const res = await request(app).post('/api/admin/destinations').set(auth(admin.token)).send({ ...DEST, ...patch });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details ?? {})).toContain(field);
  });

  it('rejects unknown category ids', async () => {
    const admin = await createAdmin();
    const res = await request(app).post('/api/admin/destinations').set(auth(admin.token)).send({ ...DEST, categoryIds: ['00000000-0000-4000-8000-000000000000'] });
    expect(res.status).toBe(400);
    expect((await db.query('SELECT count(*)::int n FROM destinations')).rows[0].n).toBe(0); // rolled back
  });
});

describe('categories and recommendations', () => {
  it('prevents duplicate category names; delete only unlinks destinations', async () => {
    const admin = await createAdmin();
    const cat = (await request(app).post('/api/admin/categories').set(auth(admin.token)).send({ name: 'Lakes' })).body.data;
    expect((await request(app).post('/api/admin/categories').set(auth(admin.token)).send({ name: 'lakes' })).status).toBe(409);
    const dest = (await request(app).post('/api/admin/destinations').set(auth(admin.token)).send({ ...DEST, categoryIds: [cat.id] })).body.data;
    const renamed = await request(app).put(`/api/admin/categories/${cat.id}`).set(auth(admin.token)).send({ name: 'Lakes & Rivers', sortOrder: 2 });
    expect(renamed.body.data).toMatchObject({ name: 'Lakes & Rivers', slug: 'lakes', destinationCount: 1 });
    await request(app).delete(`/api/admin/categories/${cat.id}`).set(auth(admin.token));
    const d = (await request(app).get(`/api/admin/destinations/${dest.id}`).set(auth(admin.token))).body.data;
    expect(d.categoryIds).toEqual([]);
  });

  it('manages recommendations that then appear on users’ dashboards', async () => {
    const admin = await createAdmin();
    const dest = (await request(app).post('/api/admin/destinations').set(auth(admin.token)).send(DEST)).body.data;
    const rec = await request(app)
      .post('/api/admin/recommendations')
      .set(auth(admin.token))
      .send({ destinationId: dest.id, title: 'Monsoon magic in Ziro', personality: 'peaceful_explorer', priority: 10 });
    expect(rec.status).toBe(201);
    expect(rec.body.data).toMatchObject({ destinationName: 'Ziro Valley', isActive: true });

    const user = await createUser(app);
    await request(app).post('/api/profile/onboarding').set(auth(user.token)).send({ travelPersonality: 'peaceful_explorer' });
    const dash = (await request(app).get('/api/dashboard').set(auth(user.token))).body.data;
    expect(dash.recommendations[0].reasons[0]).toBe('Monsoon magic in Ziro');

    await request(app).put(`/api/admin/recommendations/${rec.body.data.id}`).set(auth(admin.token)).send({ destinationId: dest.id, title: 'Monsoon magic in Ziro', isActive: false });
    const after = (await request(app).get('/api/dashboard').set(auth(user.token))).body.data;
    expect(after.recommendations[0].reasons[0]).not.toBe('Monsoon magic in Ziro');

    expect((await request(app).delete(`/api/admin/recommendations/${rec.body.data.id}`).set(auth(admin.token))).status).toBe(200);
    expect((await request(app).get('/api/admin/recommendations').set(auth(admin.token))).body.data).toEqual([]);
    expect((await request(app).post('/api/admin/recommendations').set(auth(admin.token)).send({ destinationId: '00000000-0000-4000-8000-000000000000', title: 'Nope' })).status).toBe(400);
  });
});

describe('feedback', () => {
  it('users submit and see only their own feedback; admins review it with an audit trail', async () => {
    const admin = await createAdmin();
    const a = await createUser(app);
    const b = await createUser(app);
    const sent = await request(app).post('/api/feedback').set(auth(a.token)).send({ type: 'bug', rating: 3, subject: 'Map button', message: 'The map button did nothing on my phone.' });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({ status: 'new', type: 'bug', rating: 3 });
    expect((await request(app).get('/api/feedback').set(auth(b.token))).body.data).toEqual([]);

    const list = await request(app).get('/api/admin/feedback?status=new').set(auth(admin.token));
    expect(list.body.data[0]).toMatchObject({ subject: 'Map button', userEmail: a.email });
    expect(list.body.meta.byStatus).toEqual({ new: 1 });

    const upd = await request(app).put(`/api/admin/feedback/${sent.body.data.id}`).set(auth(admin.token)).send({ status: 'resolved', adminNote: 'Fixed — thank you!' });
    expect(upd.body.data).toMatchObject({ status: 'resolved', adminNote: 'Fixed — thank you!' });
    expect((await request(app).get('/api/feedback').set(auth(a.token))).body.data[0]).toMatchObject({ status: 'resolved', adminNote: 'Fixed — thank you!' });
    expect((await logs()).map((l) => l.action)).toEqual(['feedback.update']);
  });

  it.each([
    ['unknown type', { type: 'rant', subject: 'Hello', message: 'Long enough message here.' }],
    ['rating 6', { type: 'feedback', rating: 6, subject: 'Hello', message: 'Long enough message here.' }],
    ['short message', { type: 'feedback', subject: 'Hello', message: 'short' }],
  ])('rejects %s', async (_label, body) => {
    const { token } = await createUser(app);
    expect((await request(app).post('/api/feedback').set(auth(token)).send(body)).status).toBe(400);
  });

  it('requires sign-in', async () => {
    expect((await request(app).post('/api/feedback').send({ type: 'feedback', subject: 'Hi', message: 'Long enough message' })).status).toBe(401);
  });

  it('activity log is filterable and paginated', async () => {
    const admin = await createAdmin();
    await request(app).post('/api/admin/categories').set(auth(admin.token)).send({ name: 'One' });
    await request(app).post('/api/admin/categories').set(auth(admin.token)).send({ name: 'Two' });
    await request(app).post('/api/admin/destinations').set(auth(admin.token)).send(DEST);
    const res = await request(app).get('/api/admin/activity-logs?action=category.&limit=1').set(auth(admin.token));
    expect(res.body.meta).toMatchObject({ total: 2, totalPages: 2 });
    expect(res.body.data[0]).toMatchObject({ action: 'category.create', adminName: 'Ada Admin', entityType: 'category' });
  });
});
