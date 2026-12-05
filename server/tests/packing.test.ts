import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock('../src/services/ai/gemini.client.js', () => ({ generateText, isGeminiConfigured: () => true }));

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function newTrip(token: string) {
  const res = await request(app)
    .post('/api/trips')
    .set(auth(token))
    .send({ destinationName: 'Manali', totalBudget: 12000, durationDays: 4, startDate: '2030-12-20', travelStyle: 'adventure', interests: ['trekking'] });
  return res.body.data.id as string;
}
const add = (token: string, tripId: string, body: Record<string, unknown>) =>
  request(app).post(`/api/trips/${tripId}/packing`).set(auth(token)).send(body);
const list = async (token: string, tripId: string) => (await request(app).get(`/api/trips/${tripId}/packing`).set(auth(token))).body.data;

const aiItems = (names: [string, string][]) => ({
  text: JSON.stringify({ items: names.map(([category, name]) => ({ category, name, quantity: 1 })) }),
  model: 'gemini-test',
});
const TEN_ITEMS: [string, string][] = [
  ['documents', 'Aadhaar card (original)'],
  ['documents', 'Photocopies of ID'],
  ['clothing', 'Thermal innerwear'],
  ['clothing', 'Warm fleece jacket'],
  ['toiletries', 'Sunscreen SPF 50'],
  ['electronics', 'Power bank'],
  ['health', 'Basic first-aid kit'],
  ['accessories', 'Small padlock'],
  ['accessories', 'Trekking shoes'],
  ['other', 'Emergency contacts card'],
];

beforeEach(async () => {
  generateText.mockReset();
  await resetTestData();
});
afterAll(closePool);

describe('packing checklist CRUD', () => {
  it('adds items, groups by category order, toggles packed and reports progress', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    await add(token, tripId, { category: 'electronics', name: 'Phone charger' });
    await add(token, tripId, { category: 'clothing', name: 'Socks', quantity: 4 });
    const docs = (await add(token, tripId, { category: 'documents', name: 'Train ticket' })).body.data;
    expect(docs).toMatchObject({ category: 'documents', name: 'Train ticket', quantity: 1, isPacked: false, source: 'user' });

    let data = await list(token, tripId);
    expect(data.items.map((i: { name: string }) => i.name)).toEqual(['Socks', 'Train ticket', 'Phone charger']);
    expect(data.progress).toEqual({ packed: 0, total: 3, percent: 0 });

    await request(app).put(`/api/packing/${docs.id}`).set(auth(token)).send({ isPacked: true });
    data = await list(token, tripId);
    expect(data.progress).toEqual({ packed: 1, total: 3, percent: 33 });

    const renamed = await request(app).put(`/api/packing/${docs.id}`).set(auth(token)).send({ name: 'Printed bus ticket', quantity: 2, isPacked: false });
    expect(renamed.body.data).toMatchObject({ name: 'Printed bus ticket', quantity: 2, isPacked: false });

    expect((await request(app).delete(`/api/packing/${docs.id}`).set(auth(token))).status).toBe(200);
    expect((await list(token, tripId)).progress.total).toBe(2);
  });

  it.each([
    ['empty name', { category: 'other', name: '  ' }],
    ['unknown category', { category: 'snacks', name: 'Chips' }],
    ['zero quantity', { category: 'other', name: 'Thing', quantity: 0 }],
    ['quantity 100', { category: 'other', name: 'Thing', quantity: 100 }],
  ])('rejects %s', async (_label, body) => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    expect((await add(token, tripId, body)).status).toBe(400);
  });

  it("keeps each traveller's checklist private", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const tripId = await newTrip(owner.token);
    const item = (await add(owner.token, tripId, { category: 'other', name: 'Diary' })).body.data;

    expect((await request(app).get(`/api/trips/${tripId}/packing`).set(auth(intruder.token))).status).toBe(404);
    expect((await add(intruder.token, tripId, { category: 'other', name: 'Sneaky' })).status).toBe(404);
    expect((await request(app).put(`/api/packing/${item.id}`).set(auth(intruder.token)).send({ isPacked: true })).status).toBe(404);
    expect((await request(app).delete(`/api/packing/${item.id}`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).post(`/api/trips/${tripId}/packing/generate`).set(auth(intruder.token))).status).toBe(404);
    expect(generateText).not.toHaveBeenCalled();
    expect((await list(owner.token, tripId)).items[0]).toMatchObject({ name: 'Diary', isPacked: false });
  });
});

describe('POST /api/trips/:id/packing/generate', () => {
  it('adds AI items, skips duplicates of existing items and within the answer, and keeps user items', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const mine = (await add(token, tripId, { category: 'electronics', name: 'Power Bank' })).body.data;
    await request(app).put(`/api/packing/${mine.id}`).set(auth(token)).send({ isPacked: true });

    generateText.mockResolvedValueOnce(aiItems([...TEN_ITEMS, ['clothing', 'Warm fleece jacket!']]));
    const res = await request(app).post(`/api/trips/${tripId}/packing/generate`).set(auth(token));
    expect(res.status).toBe(201);
    expect(res.body.data.added).toBe(9); // 11 suggested − "Power bank" (already mine) − duplicate jacket
    expect(res.body.data.skippedDuplicates).toBe(2);
    expect(res.body.data.items).toHaveLength(10);
    const myItem = res.body.data.items.find((i: { id: string }) => i.id === mine.id);
    expect(myItem).toMatchObject({ name: 'Power Bank', isPacked: true, source: 'user' });
    expect(res.body.data.items.filter((i: { source: string }) => i.source === 'ai')).toHaveLength(9);
  });

  it('grounds the prompt in the trip and forbids live weather claims', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    generateText.mockResolvedValueOnce(aiItems(TEN_ITEMS));
    await request(app).post(`/api/trips/${tripId}/packing/generate`).set(auth(token));
    const call = generateText.mock.calls[0][0];
    expect(call.systemInstruction).toMatch(/Do NOT state current or forecast weather/);
    expect(call.contents).toContain('4-day trip to Manali');
    expect(call.contents).toContain('Travel month: December');
    expect(call.contents).toContain('trekking');
    expect(call.jsonSchema).toBeDefined();
  });

  it('retries once on an invalid answer, then fails safely without adding anything', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    generateText.mockResolvedValue({ text: '{"items": [{"category": "snacks", "name": "x", "quantity": 1}]}', model: 'm' });
    const res = await request(app).post(`/api/trips/${tripId}/packing/generate`).set(auth(token));
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_INVALID_RESPONSE');
    expect(generateText).toHaveBeenCalledTimes(2);
    expect((await db.query('SELECT count(*)::int n FROM packing_items')).rows[0].n).toBe(0);
  });

  it('recovers when the retry is valid', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    generateText.mockResolvedValueOnce({ text: 'not json', model: 'm' }).mockResolvedValueOnce(aiItems(TEN_ITEMS));
    const res = await request(app).post(`/api/trips/${tripId}/packing/generate`).set(auth(token));
    expect(res.status).toBe(201);
    expect(res.body.data.added).toBe(10);
  });
});
