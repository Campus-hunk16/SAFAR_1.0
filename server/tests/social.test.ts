import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';
import { publicName } from '../src/services/social.shared.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const MISSING = '00000000-0000-4000-8000-000000000000';

/** A date relative to the database's today, as YYYY-MM-DD. */
async function day(offset: number) {
  const { rows } = await db.query<{ d: string }>(`SELECT (CURRENT_DATE + $1::int)::text AS d`, [offset]);
  return rows[0].d;
}

async function makeTrip(token: string) {
  const res = await request(app)
    .post('/api/trips')
    .set(auth(token))
    .send({ destinationName: 'Hampi', durationDays: 3, totalBudget: 9000, travelStyle: 'cultural' });
  expect(res.status).toBe(201);
  return res.body.data.id as string;
}

beforeEach(async () => {
  await resetTestData();
});
afterAll(closePool);

// ======================================================================== journal
describe('journal', () => {
  const ENTRY = { title: 'Sunrise at Matanga Hill', content: 'Climbed up before dawn. Worth every step.', mood: 'grateful', images: ['https://example.com/a.jpg'] };

  it('creates, lists, searches, updates and deletes your own entries', async () => {
    const me = await createUser(app);
    const tripId = await makeTrip(me.token);
    const created = await request(app).post('/api/journal').set(auth(me.token)).send({ ...ENTRY, tripId, entryDate: '2030-01-05' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ title: ENTRY.title, mood: 'grateful', entryDate: '2030-01-05', tripId, destinationName: 'Hampi', images: ENTRY.images });

    await request(app).post('/api/journal').set(auth(me.token)).send({ title: 'Lazy day', content: 'Cafe hopping in Hippie Island.' });
    const list = await request(app).get('/api/journal').set(auth(me.token));
    expect(list.body.data.map((e: { title: string }) => e.title)).toEqual([expect.any(String), expect.any(String)]);
    expect(list.body.meta.total).toBe(2);
    // Entry without a date gets today's date.
    expect(list.body.data.find((e: { title: string }) => e.title === 'Lazy day').entryDate).toBe(await day(0));

    const search = await request(app).get('/api/journal?q=matanga').set(auth(me.token));
    expect(search.body.data).toHaveLength(1);
    expect((await request(app).get(`/api/journal?tripId=${tripId}`).set(auth(me.token))).body.data).toHaveLength(1);
    expect((await request(app).get('/api/journal?mood=grateful').set(auth(me.token))).body.data).toHaveLength(1);

    const id = created.body.data.id;
    const upd = await request(app).put(`/api/journal/${id}`).set(auth(me.token)).send({ title: 'Sunrise, again', images: [], tripId: null, mood: null });
    expect(upd.status).toBe(200);
    expect(upd.body.data).toMatchObject({ title: 'Sunrise, again', images: [], tripId: null, mood: null });

    expect((await request(app).delete(`/api/journal/${id}`).set(auth(me.token))).status).toBe(200);
    expect((await request(app).get(`/api/journal/${id}`).set(auth(me.token))).status).toBe(404);
  });

  it('is completely private: other travellers get 404 on every route', async () => {
    const me = await createUser(app);
    const other = await createUser(app);
    const id = (await request(app).post('/api/journal').set(auth(me.token)).send(ENTRY)).body.data.id;
    expect((await request(app).get('/api/journal').set(auth(other.token))).body.data).toEqual([]);
    expect((await request(app).get(`/api/journal/${id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).put(`/api/journal/${id}`).set(auth(other.token)).send({ title: 'Mine now' })).status).toBe(404);
    expect((await request(app).delete(`/api/journal/${id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get(`/api/journal/${id}`).set(auth(me.token))).body.data.title).toBe(ENTRY.title);
  });

  it("can't be linked to someone else's trip", async () => {
    const me = await createUser(app);
    const other = await createUser(app);
    const theirTrip = await makeTrip(other.token);
    const res = await request(app).post('/api/journal').set(auth(me.token)).send({ ...ENTRY, tripId: theirTrip });
    expect(res.status).toBe(400);
    expect(res.body.error.details.tripId).toBeDefined();
  });

  it.each([
    ['empty title', { title: ' ', content: 'x' }],
    ['missing content', { title: 'Hi' }],
    ['unknown mood', { ...ENTRY, mood: 'furious' }],
    ['http image', { ...ENTRY, images: ['http://example.com/a.jpg'] }],
    ['script image', { ...ENTRY, images: ['javascript:alert(1)'] }],
    ['too many images', { ...ENTRY, images: Array(7).fill('https://example.com/a.jpg') }],
    ['impossible date', { ...ENTRY, entryDate: '2030-02-30' }],
  ])('rejects %s', async (_label, body) => {
    const me = await createUser(app);
    expect((await request(app).post('/api/journal').set(auth(me.token)).send(body)).status).toBe(400);
  });

  it('requires sign-in', async () => {
    expect((await request(app).get('/api/journal')).status).toBe(401);
  });
});

// ======================================================================== community
describe('community', () => {
  const POST = { title: 'Best sunrise spot in Hampi?', content: 'Matanga Hill or Hemakuta? Going next week, solo.', tags: ['photography', 'history'] };

  it('shows authors by first name + initial only — never email or surname', async () => {
    expect(publicName('Meera Sharma')).toBe('Meera S.');
    expect(publicName('  Asha  ')).toBe('Asha');
    expect(publicName('Rahul Kumar Verma')).toBe('Rahul V.');

    const meera = await createUser(app, { fullName: 'Meera Sharma' });
    const reader = await createUser(app);
    await request(app).post('/api/community/posts').set(auth(meera.token)).send(POST);
    const feed = await request(app).get('/api/community/posts').set(auth(reader.token));
    expect(feed.body.data[0].author).toEqual({ id: meera.id, name: 'Meera S.', avatar: null, isMe: false });
    const raw = JSON.stringify(feed.body);
    expect(raw).not.toContain(meera.email);
    expect(raw).not.toContain('Sharma');
  });

  it('creates posts, likes, comments, edits and deletes (author only)', async () => {
    const author = await createUser(app);
    const reader = await createUser(app);
    const created = await request(app).post('/api/community/posts').set(auth(author.token)).send({ ...POST, tags: ['history', 'history'] });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ title: POST.title, tags: ['history'], likeCount: 0, commentCount: 0, comments: [] });
    const id = created.body.data.id;

    expect((await request(app).post(`/api/community/posts/${id}/like`).set(auth(reader.token))).body.data).toEqual({ liked: true, likeCount: 1 });
    expect((await request(app).post(`/api/community/posts/${id}/like`).set(auth(reader.token))).body.data.likeCount).toBe(1); // idempotent
    const c = await request(app).post(`/api/community/posts/${id}/comments`).set(auth(reader.token)).send({ content: 'Matanga, go at 5:30.' });
    expect(c.status).toBe(201);
    expect(c.body.data.comments).toHaveLength(1);
    const commentId = c.body.data.comments[0].id;

    const view = await request(app).get(`/api/community/posts/${id}`).set(auth(reader.token));
    expect(view.body.data).toMatchObject({ likeCount: 1, commentCount: 1, likedByMe: true });

    // Only authors can edit/delete their own things.
    expect((await request(app).put(`/api/community/posts/${id}`).set(auth(reader.token)).send({ title: 'Hijacked' })).status).toBe(404);
    expect((await request(app).delete(`/api/community/posts/${id}`).set(auth(reader.token))).status).toBe(404);
    expect((await request(app).put(`/api/community/comments/${commentId}`).set(auth(author.token)).send({ content: 'Edited' })).status).toBe(404);
    expect((await request(app).put(`/api/community/comments/${commentId}`).set(auth(reader.token)).send({ content: 'Matanga at 5:15!' })).status).toBe(200);
    expect((await request(app).put(`/api/community/posts/${id}`).set(auth(author.token)).send({ title: 'Sunrise spot in Hampi' })).body.data.title).toBe('Sunrise spot in Hampi');

    expect((await request(app).delete(`/api/community/posts/${id}/like`).set(auth(reader.token))).body.data).toEqual({ liked: false, likeCount: 0 });
    expect((await request(app).delete(`/api/community/comments/${commentId}`).set(auth(reader.token))).status).toBe(200);
    expect((await request(app).delete(`/api/community/posts/${id}`).set(auth(author.token))).status).toBe(200);
    expect((await request(app).get(`/api/community/posts/${id}`).set(auth(author.token))).status).toBe(404);
  });

  it('filters the feed by search, tag and "mine"', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    await request(app).post('/api/community/posts').set(auth(a.token)).send(POST);
    await request(app).post('/api/community/posts').set(auth(b.token)).send({ title: 'Cafes in Pondy', content: 'Looking for quiet cafes to read in.', tags: ['cafes'] });
    expect((await request(app).get('/api/community/posts').set(auth(a.token))).body.meta.total).toBe(2);
    expect((await request(app).get('/api/community/posts?q=pondy').set(auth(a.token))).body.data).toHaveLength(1);
    expect((await request(app).get('/api/community/posts?tag=photography').set(auth(a.token))).body.data[0].title).toBe(POST.title);
    expect((await request(app).get('/api/community/posts?mine=true').set(auth(b.token))).body.data[0].title).toBe('Cafes in Pondy');
    expect((await request(app).get('/api/community/posts?tag=dating').set(auth(a.token))).status).toBe(400);
  });

  it('blocking hides both people from each other, and unblocking restores it', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    const postA = (await request(app).post('/api/community/posts').set(auth(a.token)).send(POST)).body.data.id;
    const postB = (await request(app).post('/api/community/posts').set(auth(b.token)).send({ ...POST, title: 'From B, a question' })).body.data.id;
    await request(app).post(`/api/community/posts/${postA}/comments`).set(auth(b.token)).send({ content: 'Comment from B' });

    expect((await request(app).post(`/api/community/blocks/${b.id}`).set(auth(a.token))).status).toBe(201);
    // A no longer sees B's post or comment…
    const aFeed = await request(app).get('/api/community/posts').set(auth(a.token));
    expect(aFeed.body.data.map((p: { id: string }) => p.id)).toEqual([postA]);
    expect((await request(app).get(`/api/community/posts/${postA}`).set(auth(a.token))).body.data).toMatchObject({ comments: [], commentCount: 0 });
    expect((await request(app).get(`/api/community/posts/${postB}`).set(auth(a.token))).status).toBe(404);
    // …and B no longer sees A's (B is not told why).
    expect((await request(app).get(`/api/community/posts/${postA}`).set(auth(b.token))).status).toBe(404);
    expect((await request(app).post(`/api/community/posts/${postA}/comments`).set(auth(b.token)).send({ content: 'Hello?' })).status).toBe(404);
    expect((await request(app).post(`/api/community/posts/${postA}/like`).set(auth(b.token))).status).toBe(404);

    const blocks = await request(app).get('/api/community/blocks').set(auth(a.token));
    expect(blocks.body.data).toHaveLength(1);
    expect(blocks.body.data[0].id).toBe(b.id);
    expect((await request(app).get('/api/community/blocks').set(auth(b.token))).body.data).toEqual([]);

    await request(app).delete(`/api/community/blocks/${b.id}`).set(auth(a.token));
    expect((await request(app).get('/api/community/posts').set(auth(a.token))).body.meta.total).toBe(2);
  });

  it("can't block yourself, unknown people or admins", async () => {
    const a = await createUser(app);
    const admin = await createUser(app);
    await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [admin.id]);
    expect((await request(app).post(`/api/community/blocks/${a.id}`).set(auth(a.token))).status).toBe(400);
    expect((await request(app).post(`/api/community/blocks/${MISSING}`).set(auth(a.token))).status).toBe(404);
    expect((await request(app).post(`/api/community/blocks/${admin.id}`).set(auth(a.token))).status).toBe(404);
  });

  it('reports content once per person; never your own', async () => {
    const author = await createUser(app);
    const r1 = await createUser(app);
    const postId = (await request(app).post('/api/community/posts').set(auth(author.token)).send(POST)).body.data.id;
    const report = { contentType: 'post', contentId: postId, reason: 'spam', details: 'Link farm' };
    expect((await request(app).post('/api/community/reports').set(auth(r1.token)).send(report)).status).toBe(201);
    expect((await request(app).post('/api/community/reports').set(auth(r1.token)).send(report)).status).toBe(201);
    expect((await db.query('SELECT count(*)::int AS n FROM content_reports')).rows[0].n).toBe(1);
    expect((await request(app).post('/api/community/reports').set(auth(author.token)).send(report)).status).toBe(400);
    expect((await request(app).post('/api/community/reports').set(auth(r1.token)).send({ ...report, contentId: MISSING })).status).toBe(404);
    expect((await request(app).post('/api/community/reports').set(auth(r1.token)).send({ ...report, reason: 'dislike' })).status).toBe(400);
    expect((await request(app).post('/api/community/reports').set(auth(r1.token)).send({ contentType: 'user', contentId: author.id, reason: 'harassment' })).status).toBe(201);
  });

  it.each([
    ['short title', { ...POST, title: 'Hi' }],
    ['short content', { ...POST, content: 'Too short' }],
    ['unknown tag', { ...POST, tags: ['dating'] }],
    ['too many tags', { ...POST, tags: ['art', 'food', 'yoga', 'cafes', 'nature', 'history'] }],
  ])('rejects a post with %s', async (_label, body) => {
    const a = await createUser(app);
    expect((await request(app).post('/api/community/posts').set(auth(a.token)).send(body)).status).toBe(400);
  });

  it('hides content from suspended accounts', async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    await request(app).post('/api/community/posts').set(auth(a.token)).send(POST);
    await db.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [a.id]);
    expect((await request(app).get('/api/community/posts').set(auth(b.token))).body.data).toEqual([]);
  });

  it('caps new content per user per hour', async () => {
    const limited = createApp({ communityRateLimit: 2 });
    const a = await createUser(limited);
    const b = await createUser(limited);
    for (let i = 0; i < 2; i++) expect((await request(limited).post('/api/community/posts').set(auth(a.token)).send(POST)).status).toBe(201);
    expect((await request(limited).post('/api/community/posts').set(auth(a.token)).send(POST)).status).toBe(429);
    expect((await request(limited).post('/api/community/posts').set(auth(b.token)).send(POST)).status).toBe(201);
  });
});

// ======================================================================== circles
describe('travel circles', () => {
  const circle = async (extra: Record<string, unknown> = {}) => ({
    title: 'Sunrise photo walk',
    description: 'Easy walk to Hemakuta Hill for sunrise photos, then breakfast.',
    interest: 'photography',
    city: 'Hampi',
    activityDate: await day(7),
    meetingPoint: 'Virupaksha Temple main gate',
    maxMembers: 3,
    ...extra,
  });

  it('creates a circle with the host as first member', async () => {
    const host = await createUser(app, { fullName: 'Kavya Rao' });
    const res = await request(app).post('/api/circles').set(auth(host.token)).send(await circle());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'open', memberCount: 1, spotsLeft: 2, myRole: 'host', isMember: true, meetingPoint: 'Virupaksha Temple main gate' });
    expect(res.body.data.host.name).toBe('Kavya R.');
    expect(res.body.data.members).toEqual([expect.objectContaining({ id: host.id, role: 'host', name: 'Kavya R.' })]);
  });

  it('shows the meeting point and members only to people in the circle', async () => {
    const host = await createUser(app);
    const visitor = await createUser(app);
    const id = (await request(app).post('/api/circles').set(auth(host.token)).send(await circle())).body.data.id;
    const asVisitor = await request(app).get(`/api/circles/${id}`).set(auth(visitor.token));
    expect(asVisitor.body.data).toMatchObject({ meetingPoint: null, meetingPointHidden: true, members: null, isMember: false, memberCount: 1 });
    const list = await request(app).get('/api/circles').set(auth(visitor.token));
    expect(list.body.data[0].meetingPoint).toBeNull();
    expect(JSON.stringify(list.body)).not.toContain('Virupaksha');

    const joined = await request(app).post(`/api/circles/${id}/join`).set(auth(visitor.token));
    expect(joined.status).toBe(200);
    expect(joined.body.data).toMatchObject({ meetingPoint: 'Virupaksha Temple main gate', isMember: true, myRole: 'member', memberCount: 2 });
    expect(joined.body.data.members).toHaveLength(2);
    expect(JSON.stringify(joined.body)).not.toContain(host.email);
  });

  it('enforces capacity, closing, cancelling and leaving', async () => {
    const host = await createUser(app);
    const [a, b, c] = [await createUser(app), await createUser(app), await createUser(app)];
    const id = (await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ maxMembers: 3 }))).body.data.id;
    expect((await request(app).post(`/api/circles/${id}/join`).set(auth(a.token))).status).toBe(200);
    expect((await request(app).post(`/api/circles/${id}/join`).set(auth(a.token))).status).toBe(200); // idempotent
    expect((await request(app).post(`/api/circles/${id}/join`).set(auth(b.token))).body.data.spotsLeft).toBe(0);
    const full = await request(app).post(`/api/circles/${id}/join`).set(auth(c.token));
    expect(full.status).toBe(409);
    expect(full.body.error.message).toMatch(/full/);

    expect((await request(app).delete(`/api/circles/${id}/join`).set(auth(b.token))).status).toBe(200);
    expect((await request(app).put(`/api/circles/${id}/status`).set(auth(a.token)).send({ status: 'closed' })).status).toBe(403);
    expect((await request(app).put(`/api/circles/${id}/status`).set(auth(host.token)).send({ status: 'closed' })).body.data.status).toBe('closed');
    expect((await request(app).post(`/api/circles/${id}/join`).set(auth(c.token))).status).toBe(409);
    expect((await request(app).delete(`/api/circles/${id}/join`).set(auth(host.token))).status).toBe(400); // hosts cancel instead

    expect((await request(app).put(`/api/circles/${id}/status`).set(auth(host.token)).send({ status: 'cancelled' })).body.data.status).toBe('cancelled');
    expect((await request(app).get('/api/circles').set(auth(c.token))).body.data).toEqual([]); // cancelled circles leave discovery
    const mine = await request(app).get('/api/circles/mine').set(auth(a.token));
    expect(mine.body.data[0]).toMatchObject({ id, status: 'cancelled' });
    expect((await request(app).put(`/api/circles/${id}/status`).set(auth(host.token)).send({ status: 'open' })).status).toBe(409);
  });

  it('lets the host edit and remove members, but not shrink below the group size', async () => {
    const host = await createUser(app);
    const a = await createUser(app);
    const b = await createUser(app);
    const id = (await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ maxMembers: 4 }))).body.data.id;
    await request(app).post(`/api/circles/${id}/join`).set(auth(a.token));
    await request(app).post(`/api/circles/${id}/join`).set(auth(b.token));
    const tooSmall = await request(app).put(`/api/circles/${id}`).set(auth(host.token)).send({ maxMembers: 2 });
    expect(tooSmall.status).toBe(400);
    expect(tooSmall.body.error.details.maxMembers[0]).toMatch(/3 people/);
    expect((await request(app).put(`/api/circles/${id}`).set(auth(a.token)).send({ title: 'Mine now' })).status).toBe(403);
    expect((await request(app).put(`/api/circles/${id}`).set(auth(host.token)).send({ title: 'Sunrise walk + chai' })).body.data.title).toBe('Sunrise walk + chai');

    const removed = await request(app).delete(`/api/circles/${id}/members/${a.id}`).set(auth(host.token));
    expect(removed.body.data.memberCount).toBe(2);
    expect((await request(app).delete(`/api/circles/${id}/members/${host.id}`).set(auth(host.token))).status).toBe(400);
    expect((await request(app).delete(`/api/circles/${id}/members/${b.id}`).set(auth(a.token))).status).toBe(403);
  });

  it('only allows dates from today up to a year ahead, and past circles read as completed', async () => {
    const host = await createUser(app);
    const past = await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ activityDate: await day(-1) }));
    expect(past.status).toBe(400);
    expect(past.body.error.details.activityDate).toBeDefined();
    expect((await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ activityDate: await day(400) }))).status).toBe(400);
    expect((await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ activityDate: await day(0) }))).status).toBe(201);

    const id = (await request(app).post('/api/circles').set(auth(host.token)).send(await circle())).body.data.id;
    await db.query(`UPDATE travel_circles SET activity_date = CURRENT_DATE - 2 WHERE id = $1`, [id]);
    expect((await request(app).get(`/api/circles/${id}`).set(auth(host.token))).body.data.status).toBe('completed');
    expect((await request(app).get('/api/circles').set(auth(host.token))).body.meta.total).toBe(1); // only today's circle
    const other = await createUser(app);
    const late = await request(app).post(`/api/circles/${id}/join`).set(auth(other.token));
    expect(late.status).toBe(409);
    expect(late.body.error.message).toMatch(/already happened/);
  });

  it('filters discovery by city, interest and search', async () => {
    const host = await createUser(app);
    await request(app).post('/api/circles').set(auth(host.token)).send(await circle());
    await request(app).post('/api/circles').set(auth(host.token)).send(await circle({ title: 'Cafe reading morning', interest: 'cafes', city: 'Pondicherry' }));
    expect((await request(app).get('/api/circles?city=pondicherry').set(auth(host.token))).body.data).toHaveLength(1);
    expect((await request(app).get('/api/circles?interest=photography').set(auth(host.token))).body.data[0].city).toBe('Hampi');
    expect((await request(app).get('/api/circles?q=reading').set(auth(host.token))).body.data).toHaveLength(1);
  });

  it("people who blocked each other can't see or join each other's circles, and blocking removes them", async () => {
    const host = await createUser(app);
    const guest = await createUser(app);
    const id = (await request(app).post('/api/circles').set(auth(host.token)).send(await circle())).body.data.id;
    await request(app).post(`/api/circles/${id}/join`).set(auth(guest.token));
    await request(app).post(`/api/community/blocks/${host.id}`).set(auth(guest.token));
    expect((await request(app).get(`/api/circles/${id}`).set(auth(guest.token))).status).toBe(404);
    expect((await request(app).get('/api/circles').set(auth(guest.token))).body.data).toEqual([]);
    expect((await request(app).post(`/api/circles/${id}/join`).set(auth(guest.token))).status).toBe(404);
    expect((await request(app).get(`/api/circles/${id}`).set(auth(host.token))).body.data.memberCount).toBe(1);
  });

  it.each([
    ['unknown interest', { interest: 'dating' }],
    ['too many people', { maxMembers: 21 }],
    ['too few people', { maxMembers: 1 }],
    ['missing city', { city: '' }],
    ['bad date', { activityDate: '2030-13-01' }],
  ])('rejects a circle with %s', async (_label, extra) => {
    const host = await createUser(app);
    expect((await request(app).post('/api/circles').set(auth(host.token)).send(await circle(extra))).status).toBe(400);
  });
});

// ======================================================================== moderation
describe('moderation (admin)', () => {
  async function admin() {
    const u = await createUser(app, { fullName: 'Mod Erator' });
    await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [u.id]);
    return u;
  }
  const POST = { title: 'Totally real offer', content: 'Click this link for cheap tickets!!!', tags: [] };

  it.each([
    ['get', '/api/admin/reports'],
    ['put', `/api/admin/reports/${MISSING}`],
    ['get', '/api/admin/community/posts'],
    ['put', `/api/admin/community/posts/${MISSING}/status`],
    ['put', `/api/admin/community/comments/${MISSING}/status`],
    ['get', '/api/admin/circles'],
    ['put', `/api/admin/circles/${MISSING}/status`],
  ])('%s %s is admin-only', async (method, path) => {
    const u = await createUser(app);
    const r = request(app) as never as Record<string, (p: string) => request.Test>;
    expect((await r[method](path).send({})).status).toBe(401);
    expect((await r[method](path).set(auth(u.token)).send({})).status).toBe(403);
  });

  it('reviews reports, hides a post (author still sees it, marked hidden) and audits everything', async () => {
    const mod = await admin();
    const author = await createUser(app);
    const reader = await createUser(app);
    const postId = (await request(app).post('/api/community/posts').set(auth(author.token)).send(POST)).body.data.id;
    await request(app).post('/api/community/reports').set(auth(reader.token)).send({ contentType: 'post', contentId: postId, reason: 'spam' });

    const reports = await request(app).get('/api/admin/reports?status=open').set(auth(mod.token));
    expect(reports.body.data).toHaveLength(1);
    expect(reports.body.data[0]).toMatchObject({ contentType: 'post', contentId: postId, targetTitle: POST.title, targetStatus: 'published', reportCount: 1, ownerId: author.id });
    expect(reports.body.meta.byStatus).toEqual({ open: 1 });

    const hidden = await request(app).put(`/api/admin/community/posts/${postId}/status`).set(auth(mod.token)).send({ status: 'hidden' });
    expect(hidden.body.data.status).toBe('hidden');
    // Report closed automatically; reader can't see it; author sees it flagged as hidden and can't edit it back.
    expect((await request(app).get('/api/admin/reports?status=open').set(auth(mod.token))).body.data).toEqual([]);
    expect((await request(app).get(`/api/community/posts/${postId}`).set(auth(reader.token))).status).toBe(404);
    expect((await request(app).get(`/api/community/posts/${postId}`).set(auth(author.token))).body.data.status).toBe('hidden');

    await request(app).put(`/api/admin/community/posts/${postId}/status`).set(auth(mod.token)).send({ status: 'removed' });
    expect((await request(app).get(`/api/community/posts/${postId}`).set(auth(author.token))).status).toBe(404);
    expect((await request(app).put(`/api/community/posts/${postId}`).set(auth(author.token)).send({ title: 'Back again' })).status).toBe(404);

    const posts = await request(app).get('/api/admin/community/posts?status=removed').set(auth(mod.token));
    expect(posts.body.data[0]).toMatchObject({ id: postId, authorEmail: author.email });

    const actions = (await db.query('SELECT action FROM admin_activity_logs ORDER BY created_at')).rows.map((r) => r.action);
    expect(actions).toEqual(['post.moderate', 'post.moderate']);
  });

  it('moderates comments and circles, and resolves reports directly', async () => {
    const mod = await admin();
    const author = await createUser(app);
    const host = await createUser(app);
    const reader = await createUser(app);
    const postId = (await request(app).post('/api/community/posts').set(auth(author.token)).send({ ...POST, title: 'Normal question here' })).body.data.id;
    const commentId = (await request(app).post(`/api/community/posts/${postId}/comments`).set(auth(reader.token)).send({ content: 'Rude reply' })).body.data.comments[0].id;
    await request(app).put(`/api/admin/community/comments/${commentId}/status`).set(auth(mod.token)).send({ status: 'removed' });
    expect((await request(app).get(`/api/community/posts/${postId}`).set(auth(author.token))).body.data.comments).toEqual([]);

    const circleId = (
      await request(app).post('/api/circles').set(auth(host.token)).send({
        title: 'Night walk', description: 'Late night walk around the old town.', interest: 'nightlife', city: 'Goa', activityDate: await day(3),
      })
    ).body.data.id;
    const rep = await request(app).post('/api/community/reports').set(auth(reader.token)).send({ contentType: 'circle', contentId: circleId, reason: 'unsafe' });
    expect(rep.status).toBe(201);
    const reportId = (await request(app).get('/api/admin/reports').set(auth(mod.token))).body.data[0].id;
    expect((await request(app).put(`/api/admin/reports/${reportId}`).set(auth(mod.token)).send({ status: 'dismissed' })).body.data.status).toBe('dismissed');
    expect((await request(app).put(`/api/admin/reports/${reportId}`).set(auth(mod.token)).send({ status: 'open' })).status).toBe(400);

    await request(app).put(`/api/admin/circles/${circleId}/status`).set(auth(mod.token)).send({ status: 'removed' });
    expect((await request(app).get(`/api/circles/${circleId}`).set(auth(host.token))).status).toBe(404);
    expect((await request(app).get('/api/admin/circles').set(auth(mod.token))).body.data[0]).toMatchObject({ id: circleId, status: 'removed', hostEmail: host.email });

    const actions = (await db.query('SELECT action FROM admin_activity_logs ORDER BY created_at')).rows.map((r) => r.action);
    expect(actions).toEqual(['comment.moderate', 'report.resolve', 'circle.moderate']);
  });
});
