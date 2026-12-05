import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';
import { fromPaise, splitByPercent, toPaise } from '../src/utils/money.js';

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function newTrip(token: string, totalBudget: number | string = 8000) {
  const res = await request(app).post('/api/trips').set(auth(token)).send({ destinationName: 'Udaipur', totalBudget, durationDays: 3 });
  return res.body.data.id as string;
}
const addExpense = (token: string, tripId: string, body: Record<string, unknown>) =>
  request(app).post(`/api/trips/${tripId}/expenses`).set(auth(token)).send(body);
const getBudget = async (token: string, tripId: string) => (await request(app).get(`/api/trips/${tripId}/budget`).set(auth(token))).body.data;

beforeEach(resetTestData);
afterAll(closePool);

describe('money helpers', () => {
  it('converts rupees and paise exactly', () => {
    expect(toPaise('0.10') + toPaise('0.20')).toBe(30);
    expect(fromPaise(30)).toBe('0.30');
    expect(fromPaise(-1250)).toBe('-12.50');
    expect(fromPaise(5)).toBe('0.05');
  });

  it('splits a total so the parts add up exactly', () => {
    const parts = splitByPercent(800001, { a: 20, b: 35, c: 20, d: 15, e: 5, f: 5 });
    expect(Object.values(parts).reduce((s, n) => s + n, 0)).toBe(800001);
  });
});

describe('GET /api/trips/:id/budget', () => {
  it('suggests a split that adds up exactly to an odd budget', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token, '8000.01');
    const b = await getBudget(token, tripId);
    expect(b.hasAllocation).toBe(false);
    expect(b.totalBudget).toBe('8000.01');
    expect(b.categories.map((c: { category: string }) => c.category)).toEqual([
      'transportation',
      'accommodation',
      'food',
      'activities',
      'shopping',
      'miscellaneous',
    ]);
    expect(b.categories[1].planned).toBe('2800.00'); // 35%
    expect(b.totals.planned).toBe('8000.01');
    expect(b.totals.unallocated).toBe('0.00');
    expect(b.totals).toMatchObject({ spent: '0.00', remaining: '8000.01', percentUsed: 0, overBudget: false });
  });

  it('adds decimal expenses without floating-point drift', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token, 1);
    for (const amount of [0.1, 0.2, '0.30']) await addExpense(token, tripId, { category: 'food', amount });
    const b = await getBudget(token, tripId);
    const food = b.categories.find((c: { category: string }) => c.category === 'food');
    expect(food.spent).toBe('0.60');
    expect(food.expenseCount).toBe(3);
    expect(b.totals).toMatchObject({ spent: '0.60', remaining: '0.40', percentUsed: 60 });
  });

  it('reports overspending per category and overall', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token, 1000);
    await request(app)
      .put(`/api/trips/${tripId}/budget`)
      .set(auth(token))
      .send({ transportation: 200, accommodation: 400, food: 200, activities: 100, shopping: 50, miscellaneous: 50 });
    await addExpense(token, tripId, { category: 'food', amount: 350.5 });
    await addExpense(token, tripId, { category: 'accommodation', amount: 900 });

    const b = await getBudget(token, tripId);
    const food = b.categories.find((c: { category: string }) => c.category === 'food');
    expect(food).toMatchObject({ planned: '200.00', spent: '350.50', remaining: '-150.50', overspent: true, percentUsed: 175 });
    expect(b.totals).toMatchObject({ spent: '1250.50', remaining: '-250.50', overBudget: true, percentUsed: 125 });
  });
});

describe('PUT /api/trips/:id/budget', () => {
  const split = { transportation: '1500.50', accommodation: 3000, food: 1500, activities: 1000, shopping: 500, miscellaneous: '499.50' };

  it('saves a planned split and returns the updated summary', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const res = await request(app).put(`/api/trips/${tripId}/budget`).set(auth(token)).send(split);
    expect(res.status).toBe(200);
    expect(res.body.data.hasAllocation).toBe(true);
    expect(res.body.data.categories[0].planned).toBe('1500.50');
    expect(res.body.data.totals).toMatchObject({ planned: '8000.00', unallocated: '0.00' });

    // Updating again overwrites (upsert), not duplicates.
    const again = await request(app).put(`/api/trips/${tripId}/budget`).set(auth(token)).send({ ...split, shopping: 0 });
    expect(again.body.data.totals.unallocated).toBe('500.00');
  });

  it('rejects a split larger than the trip budget', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const res = await request(app).put(`/api/trips/${tripId}/budget`).set(auth(token)).send({ ...split, food: 1500.01 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['a missing category', (() => { const { food, ...rest } = split; void food; return rest; })()],
    ['a negative value', { ...split, food: -1 }],
    ['three decimals', { ...split, food: 1.005 }],
  ])('rejects %s', async (_label, body) => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    expect((await request(app).put(`/api/trips/${tripId}/budget`).set(auth(token)).send(body)).status).toBe(400);
  });
});

describe('expenses', () => {
  it('creates, lists (newest first, filterable), updates and deletes', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const a = (await addExpense(token, tripId, { category: 'food', amount: 250, description: 'Thali', expenseDate: '2030-01-05' })).body.data;
    await addExpense(token, tripId, { category: 'transportation', amount: 600, expenseDate: '2030-01-06' });
    expect(a).toMatchObject({ category: 'food', amount: '250.00', description: 'Thali', expenseDate: '2030-01-05' });

    const all = (await request(app).get(`/api/trips/${tripId}/expenses`).set(auth(token))).body.data;
    expect(all.map((e: { category: string }) => e.category)).toEqual(['transportation', 'food']);
    const food = (await request(app).get(`/api/trips/${tripId}/expenses?category=food`).set(auth(token))).body.data;
    expect(food).toHaveLength(1);

    const updated = await request(app).put(`/api/expenses/${a.id}`).set(auth(token)).send({ amount: '275.75', description: '' });
    expect(updated.body.data).toMatchObject({ amount: '275.75', description: null, category: 'food' });

    expect((await request(app).delete(`/api/expenses/${a.id}`).set(auth(token))).status).toBe(200);
    expect((await request(app).delete(`/api/expenses/${a.id}`).set(auth(token))).status).toBe(404);
    expect((await getBudget(token, tripId)).totals.spent).toBe('600.00');
  });

  it("defaults the date to today", async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const res = await addExpense(token, tripId, { category: 'shopping', amount: 99 });
    expect(res.body.data.expenseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each([
    ['zero amount', { category: 'food', amount: 0 }],
    ['negative amount', { category: 'food', amount: -5 }],
    ['three decimals', { category: 'food', amount: 1.234 }],
    ['unknown category', { category: 'bribes', amount: 10 }],
    ['impossible date', { category: 'food', amount: 10, expenseDate: '2030-02-31' }],
    ['too-long description', { category: 'food', amount: 10, description: 'x'.repeat(201) }],
  ])('rejects %s', async (_label, body) => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const res = await addExpense(token, tripId, body);
    expect(res.status).toBe(400);
  });

  it("never exposes or changes another user's expenses", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const tripId = await newTrip(owner.token);
    const exp = (await addExpense(owner.token, tripId, { category: 'food', amount: 100 })).body.data;

    expect((await request(app).get(`/api/trips/${tripId}/expenses`).set(auth(intruder.token))).status).toBe(404);
    expect((await request(app).get(`/api/trips/${tripId}/budget`).set(auth(intruder.token))).status).toBe(404);
    expect((await addExpense(intruder.token, tripId, { category: 'food', amount: 1 })).status).toBe(404);
    expect((await request(app).put(`/api/trips/${tripId}/budget`).set(auth(intruder.token)).send({ transportation: 0, accommodation: 0, food: 0, activities: 0, shopping: 0, miscellaneous: 0 })).status).toBe(404);
    expect((await request(app).put(`/api/expenses/${exp.id}`).set(auth(intruder.token)).send({ amount: 1 })).status).toBe(404);
    expect((await request(app).delete(`/api/expenses/${exp.id}`).set(auth(intruder.token))).status).toBe(404);
    expect((await getBudget(owner.token, tripId)).totals.spent).toBe('100.00');
  });

  it('deleting the trip removes its expenses and budget', async () => {
    const { token } = await createUser(app);
    const tripId = await newTrip(token);
    const exp = (await addExpense(token, tripId, { category: 'food', amount: 100 })).body.data;
    await request(app).delete(`/api/trips/${tripId}`).set(auth(token));
    expect((await request(app).put(`/api/expenses/${exp.id}`).set(auth(token)).send({ amount: 1 })).status).toBe(404);
  });
});
