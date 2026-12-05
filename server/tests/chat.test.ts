import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { AppError } from '../src/utils/AppError.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock('../src/services/ai/gemini.client.js', () => ({ generateText, isGeminiConfigured: () => true }));

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const reply = (text: string) => ({ text, model: 'gemini-test' });
const chat = (token: string, body: Record<string, unknown>) => request(app).post('/api/ai/chat').set(auth(token)).send(body);

beforeEach(async () => {
  generateText.mockReset();
  await resetTestData();
});
afterAll(closePool);

describe('POST /api/ai/chat', () => {
  it('starts a conversation, titles it from the first message and saves both messages', async () => {
    const { token } = await createUser(app, { fullName: 'Asha Traveller' });
    generateText.mockResolvedValueOnce(reply('Hi Asha! Udaipur is lovely for a calm first solo trip.'));

    const res = await chat(token, { message: 'Is Udaipur good for my first solo trip?' });
    expect(res.status).toBe(201);
    expect(res.body.data.session).toMatchObject({ title: 'Is Udaipur good for my first solo trip?', tripId: null, messageCount: 2 });
    expect(res.body.data.userMessage).toMatchObject({ role: 'user', content: 'Is Udaipur good for my first solo trip?' });
    expect(res.body.data.reply).toMatchObject({ role: 'model', content: 'Hi Asha! Udaipur is lovely for a calm first solo trip.' });

    const call = generateText.mock.calls[0][0];
    expect(call.systemInstruction).toContain('You are Shivi');
    expect(call.systemInstruction).toContain('Name: Asha');
    expect(call.systemInstruction).toMatch(/Never claim live or real-time information/);
    expect(call.systemInstruction).toContain('112');
    expect(call.contents).toEqual([{ role: 'user', text: 'Is Udaipur good for my first solo trip?' }]);
  });

  it('continues a conversation with the history in order', async () => {
    const { token } = await createUser(app);
    generateText.mockResolvedValueOnce(reply('First answer'));
    const first = await chat(token, { message: 'First question' });
    const sessionId = first.body.data.session.id;

    generateText.mockResolvedValueOnce(reply('Second answer'));
    await chat(token, { sessionId, message: 'Second question' });

    generateText.mockResolvedValueOnce(reply('Third answer'));
    await chat(token, { sessionId, message: 'Third question' });

    expect(generateText.mock.calls[2][0].contents).toEqual([
      { role: 'user', text: 'First question' },
      { role: 'model', text: 'First answer' },
      { role: 'user', text: 'Second question' },
      { role: 'model', text: 'Second answer' },
      { role: 'user', text: 'Third question' },
    ]);

    const msgs = await request(app).get(`/api/ai/sessions/${sessionId}/messages`).set(auth(token));
    expect(msgs.body.data.messages.map((m: { role: string; content: string }) => `${m.role}:${m.content}`)).toEqual([
      'user:First question',
      'model:First answer',
      'user:Second question',
      'model:Second answer',
      'user:Third question',
      'model:Third answer',
    ]);
  });

  it('only sends the most recent 20 messages, always starting with a user turn', async () => {
    const { token } = await createUser(app);
    generateText.mockResolvedValueOnce(reply('a0'));
    const sessionId = (await chat(token, { message: 'q0' })).body.data.session.id;
    for (let i = 1; i < 12; i++) {
      generateText.mockResolvedValueOnce(reply(`a${i}`));
      await chat(token, { sessionId, message: `q${i}` });
    }
    generateText.mockResolvedValueOnce(reply('last'));
    await chat(token, { sessionId, message: 'final' });
    const contents = generateText.mock.calls.at(-1)![0].contents;
    expect(contents).toHaveLength(21); // 20 history + the new message
    expect(contents[0]).toEqual({ role: 'user', text: 'q2' });
    expect(contents.at(-1)).toEqual({ role: 'user', text: 'final' });
  });

  it('gives Shivi the trip, itinerary, budget and packing context', async () => {
    const { token } = await createUser(app);
    const trip = await request(app)
      .post('/api/trips')
      .set(auth(token))
      .send({ destinationName: 'Hampi', startingCity: 'Bengaluru', totalBudget: 6000, durationDays: 2, startDate: '2030-01-10' });
    const tripId = trip.body.data.id;
    await request(app).post(`/api/trips/${tripId}/expenses`).set(auth(token)).send({ category: 'food', amount: 450.5 });
    await request(app).post(`/api/trips/${tripId}/packing`).set(auth(token)).send({ category: 'documents', name: 'ID' });
    const it = await db.query<{ id: string }>(`INSERT INTO itineraries (trip_id, summary) VALUES ($1, 'Boulders and ruins at a slow pace.') RETURNING id`, [tripId]);
    await db.query(`INSERT INTO itinerary_days (itinerary_id, day_number, title) VALUES ($1, 1, 'Royal Enclosure'), ($1, 2, 'Sunrise at Matanga')`, [it.rows[0].id]);

    generateText.mockResolvedValueOnce(reply('Happy to help with Hampi!'));
    const res = await chat(token, { tripId, message: 'Is my budget OK?' });
    expect(res.body.data.session).toMatchObject({ tripId, tripName: 'Hampi' });

    const sys = generateText.mock.calls[0][0].systemInstruction;
    expect(sys).toContain('Hampi from Bengaluru; 2 day(s); 2030-01-10 to 2030-01-11');
    expect(sys).toContain('Total budget ₹6000.00');
    expect(sys).toContain('Boulders and ruins');
    expect(sys).toContain('Day 2 "Sunrise at Matanga"');
    expect(sys).toContain('Spent so far ₹450.50; remaining ₹5549.50');
    expect(sys).toContain('Packing: 0 of 1 items packed');
  });

  it('can switch or clear the trip context of an existing conversation', async () => {
    const { token } = await createUser(app);
    const tripId = (await request(app).post('/api/trips').set(auth(token)).send({ destinationName: 'Goa', totalBudget: 5000, durationDays: 2 })).body.data.id;
    generateText.mockResolvedValue(reply('ok'));
    const sessionId = (await chat(token, { message: 'hello' })).body.data.session.id;
    expect((await chat(token, { sessionId, tripId, message: 'about Goa' })).body.data.session.tripId).toBe(tripId);
    expect((await chat(token, { sessionId, tripId: null, message: 'general' })).body.data.session.tripId).toBeNull();
  });

  it('saves nothing when the AI fails (so retrying never duplicates)', async () => {
    const { token } = await createUser(app);
    generateText.mockRejectedValueOnce(new AppError(502, 'AI_UNAVAILABLE', 'Our AI planner is busy right now.'));
    const res = await chat(token, { message: 'Hello?' });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    const { rows } = await db.query('SELECT (SELECT count(*)::int FROM chat_sessions) s, (SELECT count(*)::int FROM chat_messages) m');
    expect(rows[0]).toEqual({ s: 0, m: 0 });
  });

  it.each([
    ['empty message', { message: '   ' }],
    ['too long', { message: 'x'.repeat(2001) }],
    ['bad session id', { sessionId: 'nope', message: 'hi' }],
  ])('rejects %s', async (_label, body) => {
    const { token } = await createUser(app);
    expect((await chat(token, body)).status).toBe(400);
    expect(generateText).not.toHaveBeenCalled();
  });

  it('requires authentication', async () => {
    expect((await request(app).post('/api/ai/chat').send({ message: 'hi' })).status).toBe(401);
  });

  it('rate-limits chat per user', async () => {
    const limited = createApp({ chatRateLimit: 2 });
    const a = await createUser(limited);
    const b = await createUser(limited);
    generateText.mockResolvedValue(reply('ok'));
    const send = (token: string) => request(limited).post('/api/ai/chat').set(auth(token)).send({ message: 'hi' });
    expect((await send(a.token)).status).toBe(201);
    expect((await send(a.token)).status).toBe(201);
    expect((await send(a.token)).status).toBe(429);
    expect((await send(b.token)).status).toBe(201);
  });
});

describe('sessions', () => {
  it('lists newest-active first with a preview, renames and deletes', async () => {
    const { token } = await createUser(app);
    generateText.mockResolvedValueOnce(reply('Answer one'));
    const one = (await chat(token, { message: 'Conversation one' })).body.data.session.id;
    generateText.mockResolvedValueOnce(reply('Answer two'));
    const two = (await chat(token, { message: 'Conversation two' })).body.data.session.id;
    generateText.mockResolvedValueOnce(reply('Newest reply in one'));
    await chat(token, { sessionId: one, message: 'back to one' });

    const list = (await request(app).get('/api/ai/sessions').set(auth(token))).body.data;
    expect(list.map((s: { id: string }) => s.id)).toEqual([one, two]);
    expect(list[0]).toMatchObject({ lastMessage: 'Newest reply in one', messageCount: 4 });

    const renamed = await request(app).patch(`/api/ai/sessions/${two}`).set(auth(token)).send({ title: 'Goa ideas' });
    expect(renamed.body.data.title).toBe('Goa ideas');

    expect((await request(app).delete(`/api/ai/sessions/${two}`).set(auth(token))).status).toBe(200);
    expect((await request(app).get(`/api/ai/sessions/${two}/messages`).set(auth(token))).status).toBe(404);
    expect((await db.query('SELECT count(*)::int n FROM chat_messages')).rows[0].n).toBe(4);
  });

  it("keeps conversations private: another user can't read, continue, rename, delete or borrow trips", async () => {
    const owner = await createUser(app);
    const intruder = await createUser(app);
    const ownerTrip = (await request(app).post('/api/trips').set(auth(owner.token)).send({ destinationName: 'Secret trip', totalBudget: 1, durationDays: 1 })).body.data.id;
    generateText.mockResolvedValue(reply('private answer'));
    const sessionId = (await chat(owner.token, { message: 'my private question' })).body.data.session.id;
    generateText.mockClear();

    expect((await request(app).get('/api/ai/sessions').set(auth(intruder.token))).body.data).toEqual([]);
    expect((await request(app).get(`/api/ai/sessions/${sessionId}/messages`).set(auth(intruder.token))).status).toBe(404);
    expect((await chat(intruder.token, { sessionId, message: 'let me in' })).status).toBe(404);
    expect((await chat(intruder.token, { tripId: ownerTrip, message: 'tell me about this trip' })).status).toBe(404);
    expect((await request(app).patch(`/api/ai/sessions/${sessionId}`).set(auth(intruder.token)).send({ title: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/ai/sessions/${sessionId}`).set(auth(intruder.token))).status).toBe(404);
    expect(generateText).not.toHaveBeenCalled();

    const still = await request(app).get(`/api/ai/sessions/${sessionId}/messages`).set(auth(owner.token));
    expect(still.body.data.messages).toHaveLength(2);
  });

  it('deleting a trip keeps its conversations but removes the trip link', async () => {
    const { token } = await createUser(app);
    const tripId = (await request(app).post('/api/trips').set(auth(token)).send({ destinationName: 'Goa', totalBudget: 1, durationDays: 1 })).body.data.id;
    generateText.mockResolvedValue(reply('ok'));
    const sessionId = (await chat(token, { tripId, message: 'Goa?' })).body.data.session.id;
    await request(app).delete(`/api/trips/${tripId}`).set(auth(token));
    const s = (await request(app).get(`/api/ai/sessions/${sessionId}/messages`).set(auth(token))).body.data.session;
    expect(s).toMatchObject({ tripId: null, tripName: null });
  });
});
