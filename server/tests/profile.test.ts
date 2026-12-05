import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeEach(resetTestData);
afterAll(closePool);

describe('POST /api/profile/onboarding', () => {
  it('saves all answers and marks onboarding complete', async () => {
    const { token } = await createUser(app);
    const res = await request(app)
      .post('/api/profile/onboarding')
      .set(auth(token))
      .send({
        travelPersonality: 'peaceful_explorer',
        interests: ['cafes', 'photography', 'cafes'],
        preferredBudget: 'moderate',
        travelMood: 'calm',
        travelPace: 'slow',
        dreamDestination: '  Udaipur ',
        homeCity: 'Ahmedabad',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.user.onboardingCompleted).toBe(true);
    expect(res.body.data.profile).toMatchObject({
      travelPersonality: 'peaceful_explorer',
      dreamDestination: 'Udaipur',
      homeCity: 'Ahmedabad',
    });
    expect(res.body.data.preferences).toEqual({
      interests: ['cafes', 'photography'], // duplicates removed
      preferredBudget: 'moderate',
      travelMood: 'calm',
      travelPace: 'slow',
    });
  });

  it('allows skipping every optional question', async () => {
    const { token } = await createUser(app);
    const res = await request(app)
      .post('/api/profile/onboarding')
      .set(auth(token))
      .send({ travelPersonality: 'adventure_seeker' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.onboardingCompleted).toBe(true);
    expect(res.body.data.preferences).toEqual({
      interests: [],
      preferredBudget: null,
      travelMood: null,
      travelPace: null,
    });
  });

  it('requires a travel personality', async () => {
    const { token } = await createUser(app);
    const res = await request(app).post('/api/profile/onboarding').set(auth(token)).send({ interests: ['cafes'] });
    expect(res.status).toBe(400);
    expect(res.body.error.details.travelPersonality).toBeDefined();
  });

  it.each([
    ['unknown personality', { travelPersonality: 'party_animal' }],
    ['unknown interest', { travelPersonality: 'social_traveler', interests: ['hacking'] }],
    ['unknown budget', { travelPersonality: 'social_traveler', preferredBudget: 'free' }],
    ['unknown pace', { travelPersonality: 'social_traveler', travelPace: 'warp' }],
    ['too-long home city', { travelPersonality: 'social_traveler', homeCity: 'x'.repeat(121) }],
  ])('rejects invalid input: %s', async (_label, body) => {
    const { token } = await createUser(app);
    const res = await request(app).post('/api/profile/onboarding').set(auth(token)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/profile/onboarding').send({ travelPersonality: 'luxury_flyer' });
    expect(res.status).toBe(401);
  });
});

describe('profile updates', () => {
  it('GET /api/profile returns the signed-in user only', async () => {
    const a = await createUser(app, { fullName: 'Alpha' });
    await createUser(app, { fullName: 'Beta' });
    const res = await request(app).get('/api/profile').set(auth(a.token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.fullName).toBe('Alpha');
  });

  it('PUT /api/profile updates only the fields sent', async () => {
    const { token } = await createUser(app);
    await request(app).put('/api/profile').set(auth(token)).send({ homeCity: 'Pune', bio: 'Slow traveller' });
    const res = await request(app).put('/api/profile').set(auth(token)).send({ fullName: 'Renamed Traveller' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.fullName).toBe('Renamed Traveller');
    expect(res.body.data.profile).toMatchObject({ homeCity: 'Pune', bio: 'Slow traveller' });
  });

  it('PUT /api/profile clears a field with an empty string', async () => {
    const { token } = await createUser(app);
    await request(app).put('/api/profile').set(auth(token)).send({ homeCity: 'Pune' });
    const res = await request(app).put('/api/profile').set(auth(token)).send({ homeCity: '' });
    expect(res.body.data.profile.homeCity).toBeNull();
  });

  it('PUT /api/profile cannot change role, email or status', async () => {
    const { token, id } = await createUser(app);
    const res = await request(app)
      .put('/api/profile')
      .set(auth(token))
      .send({ bio: 'hi', role: 'admin', email: 'evil@example.com', status: 'active' });
    expect(res.status).toBe(200);
    const { rows } = await db.query('SELECT role, email FROM users WHERE id = $1', [id]);
    expect(rows[0].role).toBe('user');
    expect(rows[0].email).not.toBe('evil@example.com');
  });

  it('PUT /api/profile rejects an empty update', async () => {
    const { token } = await createUser(app);
    const res = await request(app).put('/api/profile').set(auth(token)).send({});
    expect(res.status).toBe(400);
  });

  it('PUT /api/profile/preferences updates preferences', async () => {
    const { token } = await createUser(app);
    const res = await request(app)
      .put('/api/profile/preferences')
      .set(auth(token))
      .send({ interests: ['trekking', 'nature'], travelPace: 'fast' });
    expect(res.status).toBe(200);
    expect(res.body.data.preferences).toMatchObject({ interests: ['trekking', 'nature'], travelPace: 'fast' });
  });
});

describe('public destination catalogue', () => {
  beforeEach(async () => {
    await db.query(`TRUNCATE destinations, destination_categories CASCADE`);
    await db.query(`INSERT INTO destination_categories (name, slug, sort_order) VALUES ('Beaches','beaches',1), ('Cafes','cafes',2)`);
    for (const [i, slug] of ['alpha', 'bravo', 'charlie'].entries()) {
      const { rows } = await db.query(
        `INSERT INTO destinations (name, slug, country, short_description, description, budget_level, est_daily_budget_min, is_published)
         VALUES ($1, $1, 'India', 'Short', 'Long', 'budget', 1500.50, $2) RETURNING id`,
        [slug, i < 2],
      );
      await db.query(
        `INSERT INTO destination_category_map (destination_id, category_id) SELECT $1, id FROM destination_categories`,
        [rows[0].id],
      );
      await db.query(
        `INSERT INTO destination_images (destination_id, url, alt_text, credit, is_primary) VALUES ($1, 'https://example.com/a.jpg', 'Alt', 'Credit', true)`,
        [rows[0].id],
      );
    }
  });

  it('GET /api/destinations is public, paginated and hides unpublished entries', async () => {
    const res = await request(app).get('/api/destinations?limit=1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    const card = res.body.data[0];
    expect(card).toMatchObject({
      name: 'alpha',
      estDailyBudgetMin: '1500.50',
      image: { url: 'https://example.com/a.jpg', alt: 'Alt', credit: 'Credit' },
    });
    expect(card.categories.map((c: { slug: string }) => c.slug)).toEqual(['beaches', 'cafes']);
  });

  it('rejects an out-of-range limit', async () => {
    const res = await request(app).get('/api/destinations?limit=500');
    expect(res.status).toBe(400);
  });

  it('GET /api/categories counts only published destinations', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.data.map((c: { slug: string; destinationCount: number }) => [c.slug, c.destinationCount])).toEqual([
      ['beaches', 2],
      ['cafes', 2],
    ]);
  });
});
