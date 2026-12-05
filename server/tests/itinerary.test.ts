import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { AppError } from '../src/utils/AppError.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

// Replace the Gemini client: no network calls in tests. (vi.mock is hoisted above the imports.)
const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock('../src/services/ai/gemini.client.js', () => ({
  generateText,
  isGeminiConfigured: () => true,
}));

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** A realistic, valid AI answer for an N-day trip. */
function validItinerary(days = 3, costPerDay = 2000) {
  return {
    summary: 'A calm, lake-side solo trip with cafes, sunsets and slow mornings.',
    totalEstimatedCost: days * costPerDay,
    days: Array.from({ length: days }, (_, i) => ({
      dayNumber: i + 1,
      title: `Day ${i + 1} theme`,
      estimatedCost: costPerDay,
      activities: [
        { timeOfDay: 'morning', title: `Sight ${i + 1}`, description: 'Walk around.', placeName: `Place ${i + 1}`, category: 'sightseeing', estimatedCost: 300 },
        { timeOfDay: 'afternoon', title: 'Lunch', description: 'Thali.', placeName: `Cafe ${i + 1}`, category: 'food', estimatedCost: 400 },
        { timeOfDay: 'evening', title: `Sunset ${i + 1}`, description: 'Relax.', placeName: `Ghat ${i + 1}`, category: 'activity', estimatedCost: 0 },
      ],
      travelTips: ['Carry water'],
      alternatives: ['Museum if it rains'],
    })),
  };
}

const reply = (obj: unknown, model = 'gemini-test') => ({ text: JSON.stringify(obj), model });

async function tripFor(token: string, extra: Record<string, unknown> = {}) {
  const res = await request(app)
    .post('/api/trips')
    .set(auth(token))
    .send({ destinationName: 'Udaipur', startingCity: 'Ahmedabad', totalBudget: 8000, durationDays: 3, startDate: '2030-01-05', ...extra });
  return res.body.data.id as string;
}

beforeEach(async () => {
  generateText.mockReset();
  await resetTestData();
});
afterAll(closePool);

describe('POST /api/trips/:id/itinerary/generate', () => {
  it('generates, validates and saves a structured itinerary with dates', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    generateText.mockResolvedValueOnce(reply(validItinerary()));

    const res = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    expect(res.status).toBe(201);
    const it = res.body.data;
    expect(it.summary).toMatch(/lake-side/);
    expect(it.totalEstimatedCost).toBe('6000.00');
    expect(it.model).toBe('gemini-test');
    expect(it.days.map((d: { dayNumber: number; date: string }) => [d.dayNumber, d.date])).toEqual([
      [1, '2030-01-05'],
      [2, '2030-01-06'],
      [3, '2030-01-07'],
    ]);
    expect(it.days[0].activities.map((a: { timeOfDay: string }) => a.timeOfDay)).toEqual(['morning', 'afternoon', 'evening']);

    // Persisted; trip now reports it has an itinerary.
    const saved = await request(app).get(`/api/trips/${tripId}/itinerary`).set(auth(token));
    expect(saved.body.data.days).toHaveLength(3);
    expect((await request(app).get(`/api/trips/${tripId}`).set(auth(token))).body.data.hasItinerary).toBe(true);
    const raw = await db.query('SELECT raw_response FROM itineraries');
    expect(raw.rows[0].raw_response.days).toHaveLength(3);
  });

  it('sends the trip, budget, dates, profile and catalogue facts in the prompt', async () => {
    await db.query('TRUNCATE destinations CASCADE');
    const dest = await db.query<{ id: string }>(
      `INSERT INTO destinations (name, slug, country, short_description, description, budget_level, attractions)
       VALUES ('Udaipur', 'udaipur', 'India', 's', 'City of lakes', 'moderate', ARRAY['City Palace']) RETURNING id`,
    );
    const { token } = await createUser(app);
    await request(app)
      .post('/api/profile/onboarding')
      .set(auth(token))
      .send({ travelPersonality: 'peaceful_explorer', travelPace: 'slow', interests: ['photography'] });
    const tripId = await tripFor(token, { destinationId: dest.rows[0].id, interests: ['cafes'], mood: 'calm' });
    generateText.mockResolvedValueOnce(reply(validItinerary()));

    await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    const call = generateText.mock.calls[0][0];
    expect(call.jsonSchema).toBeDefined();
    expect(call.systemInstruction).toMatch(/Never invent opening hours/);
    expect(call.contents).toContain('Total budget: ₹8000');
    expect(call.contents).toContain('Starting from: Ahmedabad');
    expect(call.contents).toContain('Day 1: 2030-01-05');
    expect(call.contents).toContain('Travel personality: peaceful explorer');
    expect(call.contents).toContain('Pace: slow');
    expect(call.contents).toContain('cafes, photography');
    expect(call.contents).toContain('City Palace');
  });

  it('retries once with feedback when the AI breaks the rules, then saves the corrected plan', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    const overBudget = validItinerary(3, 5000); // ₹15,000 > ₹8,000
    generateText.mockResolvedValueOnce(reply(overBudget)).mockResolvedValueOnce(reply(validItinerary()));

    const res = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    expect(res.status).toBe(201);
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(generateText.mock.calls[1][0].contents).toMatch(/above the ₹8000 budget/);
  });

  it.each([
    ['malformed JSON', { text: '{"summary": "oops', model: 'm' }],
    ['wrong number of days', reply(validItinerary(2))],
    ['missing an evening plan', reply({ ...validItinerary(), days: validItinerary().days.map((d) => ({ ...d, activities: d.activities.slice(0, 2) })) })],
    ['the same attraction on two days', reply({ ...validItinerary(), days: validItinerary().days.map((d) => ({ ...d, activities: d.activities.map((a) => (a.category === 'sightseeing' ? { ...a, placeName: 'City Palace' } : a)) })) })],
    ['no food recommendation', reply({ ...validItinerary(), days: validItinerary().days.map((d) => ({ ...d, activities: d.activities.map((a) => ({ ...a, category: 'activity', placeName: `${a.placeName}-${d.dayNumber}` })) })) })],
    ['an overloaded day for a slow pace', reply({ ...validItinerary(), days: validItinerary().days.map((d, i) => (i === 0 ? { ...d, activities: Array.from({ length: 6 }, (_, k) => ({ ...d.activities[k % 3], title: `x${k}`, placeName: `p${k}` })) } : d)) })],
    ['negative costs', reply({ ...validItinerary(), days: validItinerary().days.map((d) => ({ ...d, estimatedCost: -5 })) })],
  ])('rejects %s after two attempts and saves nothing', async (_label, bad) => {
    const { token } = await createUser(app);
    await request(app).post('/api/profile/onboarding').set(auth(token)).send({ travelPersonality: 'peaceful_explorer', travelPace: 'slow' });
    const tripId = await tripFor(token);
    generateText.mockResolvedValue(bad);

    const res = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_INVALID_RESPONSE');
    expect(generateText).toHaveBeenCalledTimes(2);
    expect((await db.query('SELECT count(*)::int n FROM itineraries')).rows[0].n).toBe(0);
  });

  it('keeps the previous itinerary when regeneration fails, and replaces it when it succeeds', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    generateText.mockResolvedValueOnce(reply(validItinerary()));
    await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));

    generateText.mockRejectedValueOnce(new AppError(502, 'AI_UNAVAILABLE', 'busy'));
    const failed = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe('AI_UNAVAILABLE');
    expect((await request(app).get(`/api/trips/${tripId}/itinerary`).set(auth(token))).body.data.days).toHaveLength(3);

    const second = validItinerary();
    second.summary = 'A brand new plan with different days.';
    generateText.mockResolvedValueOnce(reply(second));
    await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    const now = await request(app).get(`/api/trips/${tripId}/itinerary`).set(auth(token));
    expect(now.body.data.summary).toBe('A brand new plan with different days.');
    expect((await db.query('SELECT count(*)::int n FROM itinerary_days')).rows[0].n).toBe(3);
  });

  it('returns a clear 503 when AI is not configured', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    generateText.mockRejectedValueOnce(new AppError(503, 'AI_NOT_CONFIGURED', 'AI features are not configured on the server yet (missing GEMINI_API_KEY).'));
    const res = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_NOT_CONFIGURED');
  });

  it("cannot generate for another user's trip", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const tripId = await tripFor(owner.token);
    const res = await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(intruder.token));
    expect(res.status).toBe(404);
    expect(generateText).not.toHaveBeenCalled();
  });

  it('POST /api/ai/generate-itinerary works the same way', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    generateText.mockResolvedValueOnce(reply(validItinerary()));
    const res = await request(app).post('/api/ai/generate-itinerary').set(auth(token)).send({ tripId });
    expect(res.status).toBe(201);
    expect(res.body.data.days).toHaveLength(3);
  });

  it('rate-limits AI generation per user', async () => {
    const limited = createApp({ aiRateLimit: 2 });
    const a = await createUser(limited);
    const b = await createUser(limited);
    const tripA = await tripFor(a.token);
    const tripB = await tripFor(b.token);
    generateText.mockResolvedValue(reply(validItinerary()));
    const gen = (token: string, id: string) => request(limited).post(`/api/trips/${id}/itinerary/generate`).set(auth(token));

    expect((await gen(a.token, tripA)).status).toBe(201);
    expect((await gen(a.token, tripA)).status).toBe(201);
    const blocked = await gen(a.token, tripA);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // A different user is unaffected.
    expect((await gen(b.token, tripB)).status).toBe(201);
  });
});

describe('PUT /api/trips/:id/itinerary (manual edits)', () => {
  it('saves edited activities and keeps dates aligned', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    generateText.mockResolvedValueOnce(reply(validItinerary()));
    await request(app).post(`/api/trips/${tripId}/itinerary/generate`).set(auth(token));

    const edited = validItinerary();
    edited.days[1].activities[0] = { ...edited.days[1].activities[0], title: 'Boat ride on Lake Pichola', estimatedCost: 500 };
    const res = await request(app).put(`/api/trips/${tripId}/itinerary`).set(auth(token)).send(edited);
    expect(res.status).toBe(200);
    expect(res.body.data.days[1].activities[0].title).toBe('Boat ride on Lake Pichola');
    expect(res.body.data.days[1].date).toBe('2030-01-06');
  });

  it('rejects a different number of days than the trip', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    const res = await request(app).put(`/api/trips/${tripId}/itinerary`).set(auth(token)).send(validItinerary(2));
    expect(res.status).toBe(400);
    expect(res.body.error.details.days).toBeDefined();
  });

  it('rejects structurally invalid edits', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    const bad = validItinerary();
    (bad.days[0].activities[0] as Record<string, unknown>).timeOfDay = 'midnight';
    expect((await request(app).put(`/api/trips/${tripId}/itinerary`).set(auth(token)).send(bad)).status).toBe(400);
  });

  it('GET returns null before anything is generated', async () => {
    const { token } = await createUser(app);
    const tripId = await tripFor(token);
    const res = await request(app).get(`/api/trips/${tripId}/itinerary`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });
});
