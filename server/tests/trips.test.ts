import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const UDAIPUR_TRIP = {
  destinationName: 'Udaipur',
  startingCity: 'Ahmedabad',
  totalBudget: 8000,
  durationDays: 3,
  startDate: '2030-01-05',
  endDate: '2030-01-07',
  travelStyle: 'peaceful',
  interests: ['cafes', 'photography'],
  mood: 'calm',
  accommodationPreference: 'homestay',
  transportationPreference: 'bus',
};

let destinationId: string;

beforeEach(async () => {
  await resetTestData();
  await db.query('TRUNCATE destinations CASCADE');
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO destinations (name, slug, city, country, short_description, description, budget_level)
     VALUES ('Udaipur', 'udaipur', 'Udaipur', 'India', 's', 'd', 'moderate') RETURNING id`,
  );
  destinationId = rows[0].id;
});
afterAll(closePool);

async function createTrip(token: string, body: Record<string, unknown> = UDAIPUR_TRIP) {
  return request(app).post('/api/trips').set(auth(token)).send(body);
}

describe('POST /api/trips', () => {
  it('creates the spec example trip (Udaipur, ₹8,000, 3 days, solo)', async () => {
    const { token } = await createUser(app);
    const res = await createTrip(token, { ...UDAIPUR_TRIP, destinationId });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      destinationName: 'Udaipur',
      destinationId,
      destinationSlug: 'udaipur',
      startingCity: 'Ahmedabad',
      totalBudget: '8000.00',
      durationDays: 3,
      startDate: '2030-01-05',
      endDate: '2030-01-07',
      travellers: 1, // default
      travelStyle: 'peaceful',
      interests: ['cafes', 'photography'],
      status: 'upcoming',
      hasItinerary: false,
    });
  });

  it('calculates the end date from start date + duration', async () => {
    const { token } = await createUser(app);
    const res = await createTrip(token, { destinationName: 'Goa', totalBudget: 12000, durationDays: 4, startDate: '2030-12-30' });
    expect(res.status).toBe(201);
    expect(res.body.data.endDate).toBe('2031-01-02');
  });

  it('allows a trip without dates (still being planned)', async () => {
    const { token } = await createUser(app);
    const res = await createTrip(token, { destinationName: 'Somewhere calm', totalBudget: 5000, durationDays: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ startDate: null, endDate: null, status: 'upcoming' });
  });

  it.each([
    ['dates that disagree with the duration', { durationDays: 5 }, 'durationDays'],
    ['end before start', { startDate: '2030-01-07', endDate: '2030-01-05' }, 'endDate'],
    ['end date without start date', { startDate: null }, 'startDate'],
    ['an impossible date', { startDate: '2030-02-30', endDate: undefined }, 'startDate'],
    ['a negative budget', { totalBudget: -1 }, 'totalBudget'],
    ['more than 2 decimals', { totalBudget: 100.555 }, 'totalBudget'],
    ['zero days', { durationDays: 0, startDate: undefined, endDate: undefined }, 'durationDays'],
    ['61 days', { durationDays: 61, startDate: undefined, endDate: undefined }, 'durationDays'],
    ['21 travellers', { travellers: 21 }, 'travellers'],
    ['unknown travel style', { travelStyle: 'party' }, 'travelStyle'],
    ['unknown interest', { interests: ['hacking'] }, 'interests'],
    ['missing destination', { destinationName: '' }, 'destinationName'],
  ])('rejects %s', async (_label, patch, field) => {
    const { token } = await createUser(app);
    const res = await createTrip(token, { ...UDAIPUR_TRIP, ...patch });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[field]).toBeDefined();
  });

  it('rejects an unknown or unpublished catalogue destination', async () => {
    const { token } = await createUser(app);
    await db.query('UPDATE destinations SET is_published = false');
    const res = await createTrip(token, { ...UDAIPUR_TRIP, destinationId });
    expect(res.status).toBe(400);
    expect(res.body.error.details.destinationId).toBeDefined();
  });

  it('requires authentication', async () => {
    expect((await request(app).post('/api/trips').send(UDAIPUR_TRIP)).status).toBe(401);
  });
});

describe('reading, updating and deleting trips', () => {
  it('lists only my trips, with status filter and search', async () => {
    const me = await createUser(app);
    const other = await createUser(app);
    await createTrip(me.token);
    await createTrip(me.token, { destinationName: 'Hampi', totalBudget: 5000, durationDays: 2, startDate: '2020-03-01' });
    await createTrip(other.token, { destinationName: 'Other person trip', totalBudget: 1, durationDays: 1 });

    const all = await request(app).get('/api/trips').set(auth(me.token));
    expect(all.body.data.map((t: { destinationName: string }) => t.destinationName)).toEqual(['Hampi', 'Udaipur']);
    expect(all.body.meta.total).toBe(2);

    const completed = await request(app).get('/api/trips?status=completed').set(auth(me.token));
    expect(completed.body.data.map((t: { destinationName: string }) => t.destinationName)).toEqual(['Hampi']);

    const searched = await request(app).get('/api/trips?q=udai').set(auth(me.token));
    expect(searched.body.data.map((t: { destinationName: string }) => t.destinationName)).toEqual(['Udaipur']);
  });

  it("returns 404 for another user's trip on every route (no existence leak)", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const id = (await createTrip(owner.token)).body.data.id;

    expect((await request(app).get(`/api/trips/${id}`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).put(`/api/trips/${id}`).set(auth(intruder.token)).send({ title: 'Mine now' })).status).toBe(404);
    expect((await request(app).delete(`/api/trips/${id}`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).get(`/api/trips/${id}/itinerary`).set(auth(intruder.token))).status).toBe(404);

    const { rows } = await db.query('SELECT title FROM trips WHERE id = $1', [id]);
    expect(rows[0].title).toBeNull();
  });

  it('updates fields and keeps dates consistent', async () => {
    const { token } = await createUser(app);
    const id = (await createTrip(token)).body.data.id;

    const renamed = await request(app).put(`/api/trips/${id}`).set(auth(token)).send({ title: 'Lakes & cafes', totalBudget: 9000 });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({ title: 'Lakes & cafes', totalBudget: '9000.00', endDate: '2030-01-07' });

    // Changing the duration moves the end date.
    const longer = await request(app).put(`/api/trips/${id}`).set(auth(token)).send({ durationDays: 4 });
    expect(longer.body.data).toMatchObject({ durationDays: 4, startDate: '2030-01-05', endDate: '2030-01-08' });

    // Mismatched explicit dates are rejected.
    const bad = await request(app).put(`/api/trips/${id}`).set(auth(token)).send({ endDate: '2030-01-20' });
    expect(bad.status).toBe(400);

    // Clearing the start date clears the plan's dates.
    const undated = await request(app).put(`/api/trips/${id}`).set(auth(token)).send({ startDate: null });
    expect(undated.body.data).toMatchObject({ startDate: null, endDate: null });
  });

  it('cannot move a trip to another user via the body', async () => {
    const me = await createUser(app);
    const other = await createUser(app);
    const id = (await createTrip(me.token)).body.data.id;
    await request(app).put(`/api/trips/${id}`).set(auth(me.token)).send({ title: 'x', userId: other.id, user_id: other.id });
    const { rows } = await db.query('SELECT user_id FROM trips WHERE id = $1', [id]);
    expect(rows[0].user_id).toBe(me.id);
  });

  it('deletes a trip and everything attached to it', async () => {
    const { token, id: userId } = await createUser(app);
    const id = (await createTrip(token)).body.data.id;
    await db.query(`INSERT INTO itineraries (trip_id, summary) VALUES ($1, 'x')`, [id]);
    await db.query(`INSERT INTO saved_trips (user_id, trip_id) VALUES ($1, $2)`, [userId, id]);

    expect((await request(app).delete(`/api/trips/${id}`).set(auth(token))).status).toBe(200);
    expect((await request(app).get(`/api/trips/${id}`).set(auth(token))).status).toBe(404);
    const { rows } = await db.query(
      `SELECT (SELECT count(*)::int FROM itineraries) AS its, (SELECT count(*)::int FROM saved_trips) AS saved`,
    );
    expect(rows[0]).toEqual({ its: 0, saved: 0 });
  });

  it('rejects malformed trip ids', async () => {
    const { token } = await createUser(app);
    expect((await request(app).get('/api/trips/not-a-uuid').set(auth(token))).status).toBe(400);
  });
});
