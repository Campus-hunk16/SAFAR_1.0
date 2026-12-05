import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function addDestination(slug: string, opts: { city?: string; country?: string; personalities?: string[]; interests?: string[]; budget?: string } = {}) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO destinations (name, slug, city, country, short_description, description, budget_level, personalities, interests)
     VALUES ($1, $1, $2, $3, 'Short', 'Long', $4, $5, $6) RETURNING id`,
    [slug, opts.city ?? slug, opts.country ?? 'India', opts.budget ?? 'moderate', opts.personalities ?? [], opts.interests ?? []],
  );
  return rows[0].id;
}

/** `start`/`end` are SQL date expressions relative to CURRENT_DATE, e.g. "CURRENT_DATE - 10". */
async function addTrip(userId: string, name: string, start: string | null, end: string | null, opts: { destinationId?: string; duration?: number } = {}) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO trips (user_id, destination_id, destination_name, total_budget, duration_days, start_date, end_date)
     VALUES ($1, $2, $3, 8000, $4, ${start ?? 'NULL'}, ${end ?? 'NULL'}) RETURNING id`,
    [userId, opts.destinationId ?? null, name, opts.duration ?? 3],
  );
  return rows[0].id;
}

async function getDashboard(token: string) {
  const res = await request(app).get('/api/dashboard').set(auth(token));
  expect(res.status).toBe(200);
  return res.body.data;
}

beforeEach(async () => {
  await resetTestData();
  await db.query('TRUNCATE destinations, destination_categories, recommendations CASCADE');
});
afterAll(closePool);

describe('GET /api/dashboard', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });

  it('returns honest zeros and empty lists for a brand-new user', async () => {
    await addDestination('udaipur');
    const { token } = await createUser(app);
    const data = await getDashboard(token);
    expect(data.stats).toEqual({
      totalTrips: 0,
      upcomingTrips: 0,
      completedTrips: 0,
      citiesExplored: 0,
      countriesExplored: 0,
      favoriteDestinations: 0,
      savedTrips: 0,
    });
    expect(data.upcomingTrips).toEqual([]);
    expect(data.recentTrips).toEqual([]);
    expect(data.savedTrips).toEqual([]);
    expect(data.favoriteDestinations).toEqual([]);
    expect(data.recommendations[0].reasons).toEqual(['Popular with solo travellers']);
  });

  it('derives trip status from dates and counts stats correctly', async () => {
    const { token, id } = await createUser(app);
    const udaipur = await addDestination('udaipur', { city: 'Udaipur', country: 'India' });
    const lisbon = await addDestination('lisbon', { city: 'Lisbon', country: 'Portugal' });

    await addTrip(id, 'Udaipur', 'CURRENT_DATE - 30', 'CURRENT_DATE - 27', { destinationId: udaipur }); // completed
    await addTrip(id, 'Udaipur again', 'CURRENT_DATE - 10', 'CURRENT_DATE - 8', { destinationId: udaipur }); // completed, same city
    await addTrip(id, 'Lisbon', 'CURRENT_DATE - 20', null, { destinationId: lisbon, duration: 3 }); // completed via duration
    await addTrip(id, 'Goa', 'CURRENT_DATE - 1', 'CURRENT_DATE + 1'); // ongoing
    await addTrip(id, 'Rishikesh', 'CURRENT_DATE + 14', 'CURRENT_DATE + 16'); // upcoming
    await addTrip(id, 'Someday', null, null); // upcoming (no dates yet)

    const data = await getDashboard(token);
    expect(data.stats).toMatchObject({
      totalTrips: 6,
      completedTrips: 3,
      upcomingTrips: 3,
      citiesExplored: 2, // Udaipur twice counts once
      countriesExplored: 2, // India + Portugal
    });

    expect(data.upcomingTrips.map((t: { destinationName: string; status: string }) => [t.destinationName, t.status])).toEqual([
      ['Goa', 'ongoing'],
      ['Rishikesh', 'upcoming'],
      ['Someday', 'upcoming'],
    ]);
    expect(data.recentTrips.map((t: { destinationName: string }) => t.destinationName)).toEqual([
      'Udaipur again',
      'Lisbon',
      'Udaipur',
    ]);
  });

  it('returns trip dates as plain YYYY-MM-DD strings and money as exact strings', async () => {
    const { token, id } = await createUser(app);
    await addTrip(id, 'Goa', "DATE '2030-01-05'", "DATE '2030-01-07'");
    const [trip] = (await getDashboard(token)).upcomingTrips;
    expect(trip.startDate).toBe('2030-01-05');
    expect(trip.endDate).toBe('2030-01-07');
    expect(trip.totalBudget).toBe('8000.00');
  });

  it("never includes another user's trips, saved trips or favourites", async () => {
    const me = await createUser(app);
    const other = await createUser(app);
    const dest = await addDestination('goa');
    const otherTrip = await addTrip(other.id, 'Other trip', 'CURRENT_DATE + 5', null);
    await addTrip(other.id, 'Other past', 'CURRENT_DATE - 9', 'CURRENT_DATE - 8', { destinationId: dest });
    await db.query('INSERT INTO favorite_destinations (user_id, destination_id) VALUES ($1, $2)', [other.id, dest]);
    // Even a bookmark row pointing at someone else's trip must not leak it.
    await db.query('INSERT INTO saved_trips (user_id, trip_id) VALUES ($1, $2)', [me.id, otherTrip]);

    const data = await getDashboard(me.token);
    expect(data.stats.totalTrips).toBe(0);
    expect(data.stats.citiesExplored).toBe(0);
    expect(data.stats.favoriteDestinations).toBe(0);
    expect(data.upcomingTrips).toEqual([]);
    expect(data.savedTrips).toEqual([]);
    expect(data.favoriteDestinations).toEqual([]);
  });

  it('lists saved trips and favourite destinations', async () => {
    const { token, id } = await createUser(app);
    const dest = await addDestination('hampi');
    const trip = await addTrip(id, 'Hampi', 'CURRENT_DATE + 3', null, { destinationId: dest });
    await db.query('INSERT INTO saved_trips (user_id, trip_id) VALUES ($1, $2)', [id, trip]);
    await db.query('INSERT INTO favorite_destinations (user_id, destination_id) VALUES ($1, $2)', [id, dest]);

    const data = await getDashboard(token);
    expect(data.stats.savedTrips).toBe(1);
    expect(data.stats.favoriteDestinations).toBe(1);
    expect(data.savedTrips[0].destinationName).toBe('Hampi');
    expect(data.favoriteDestinations[0]).toMatchObject({ name: 'hampi', isFavorite: true });
    expect(data.recommendations.find((r: { name: string }) => r.name === 'hampi')?.isFavorite).toBe(true);
  });
});

describe('dashboard recommendations', () => {
  async function onboard(token: string, body: Record<string, unknown>) {
    const res = await request(app).post('/api/profile/onboarding').set(auth(token)).send(body);
    expect(res.status).toBe(200);
  }

  it('ranks destinations by personality, shared interests and budget, with reasons', async () => {
    await addDestination('perfect', { personalities: ['peaceful_explorer'], interests: ['cafes', 'photography'], budget: 'moderate' });
    await addDestination('partial', { interests: ['cafes'], budget: 'luxury' });
    await addDestination('none', { personalities: ['adventure_seeker'], interests: ['trekking'], budget: 'luxury' });
    const { token } = await createUser(app);
    await onboard(token, {
      travelPersonality: 'peaceful_explorer',
      interests: ['cafes', 'photography'],
      preferredBudget: 'moderate',
    });

    const recs = (await getDashboard(token)).recommendations;
    expect(recs.map((r: { name: string }) => r.name)).toEqual(['perfect', 'partial', 'none']);
    expect(recs[0].reasons).toEqual([
      'Suits your Peaceful Explorer style',
      'Great for cafes & photography',
      'Fits your moderate budget',
    ]);
    expect(recs[0].score).toBe(3 + 4 + 2);
    expect(recs[1].reasons).toEqual(['Great for cafes']);
  });

  it('boosts active admin recommendations that target the user', async () => {
    await addDestination('matching', { personalities: ['social_traveler'], interests: ['cafes'] });
    const curated = await addDestination('curated');
    const inactive = await addDestination('inactive-curated');
    await db.query(
      `INSERT INTO recommendations (destination_id, title, personality, is_active)
       VALUES ($1, 'Editor’s pick for social travellers', 'social_traveler', true),
              ($2, 'Hidden', NULL, false)`,
      [curated, inactive],
    );
    const { token } = await createUser(app);
    await onboard(token, { travelPersonality: 'social_traveler', interests: ['cafes'] });

    const recs = (await getDashboard(token)).recommendations;
    expect(recs[0].name).toBe('curated');
    expect(recs[0].reasons[0]).toBe('Editor’s pick for social travellers');
    expect(recs.find((r: { name: string }) => r.name === 'inactive-curated')?.reasons).toEqual([
      'Popular with solo travellers',
    ]);
  });

  it('never recommends unpublished destinations', async () => {
    const hidden = await addDestination('hidden', { personalities: ['luxury_flyer'] });
    await db.query('UPDATE destinations SET is_published = false WHERE id = $1', [hidden]);
    const { token } = await createUser(app);
    await onboard(token, { travelPersonality: 'luxury_flyer' });
    expect((await getDashboard(token)).recommendations).toEqual([]);
  });
});
