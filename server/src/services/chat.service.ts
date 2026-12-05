import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { generateText } from './ai/gemini.client.js';
import { buildShiviSystemInstruction, type ShiviContext } from './ai/shivi.prompt.js';
import { getTrip } from './trip.service.js';
import { getBudget } from './budget.service.js';
import { listPacking } from './packing.service.js';
import { getItinerary } from './itinerary.service.js';
import type { ChatInput } from '../validators/chat.validators.js';

/** How many earlier messages Shivi sees (keeps prompts small and focused). */
const HISTORY_LIMIT = 20;
const MAX_REPLY_LENGTH = 6000;

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  tripId: string | null;
  tripName: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessage: string | null;
  messageCount: number;
}

const SESSION_COLUMNS = `
  s.id, s.title, s.trip_id AS "tripId", COALESCE(t.title, t.destination_name) AS "tripName",
  s.created_at AS "createdAt", s.updated_at AS "updatedAt",
  (SELECT left(m.content, 140) FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.created_at DESC, m.role ASC LIMIT 1) AS "lastMessage",
  (SELECT count(*)::int FROM chat_messages m WHERE m.session_id = s.id) AS "messageCount"`;

async function getSession(userId: string, sessionId: string): Promise<ChatSession> {
  const { rows } = await db().query<ChatSession>(
    `SELECT ${SESSION_COLUMNS} FROM chat_sessions s LEFT JOIN trips t ON t.id = s.trip_id
      WHERE s.id = $1 AND s.user_id = $2`,
    [sessionId, userId],
  );
  if (!rows[0]) throw AppError.notFound('Conversation not found');
  return rows[0];
}

/** Everything Shivi should know, gathered from the traveller's own data. */
async function buildContext(userId: string, tripId: string | null): Promise<ShiviContext> {
  const { rows } = await db().query(
    `SELECT u.full_name, p.travel_personality, p.home_city, pr.interests, pr.travel_pace, pr.preferred_budget, pr.travel_mood
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN preferences pr ON pr.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  const u = rows[0];
  const context: ShiviContext = {
    traveller: {
      firstName: String(u.full_name).split(/\s+/)[0],
      personality: u.travel_personality,
      interests: u.interests ?? [],
      pace: u.travel_pace,
      budget: u.preferred_budget,
      mood: u.travel_mood,
      homeCity: u.home_city,
    },
    trip: null,
  };
  if (!tripId) return context;

  const [trip, itinerary, budget, packing] = await Promise.all([
    getTrip(userId, tripId),
    getItinerary(userId, tripId),
    getBudget(userId, tripId),
    listPacking(userId, tripId),
  ]);
  const spentAny = budget.categories.some((c) => c.expenseCount > 0);
  context.trip = {
    destinationName: trip.destinationName,
    country: trip.country,
    startingCity: trip.startingCity,
    dates: trip.startDate ? `${trip.startDate} to ${trip.endDate}` : null,
    durationDays: trip.durationDays,
    status: trip.status,
    totalBudget: trip.totalBudget,
    travelStyle: trip.travelStyle,
    accommodation: trip.accommodationPreference,
    transport: trip.transportationPreference,
    itinerarySummary: itinerary?.summary ?? null,
    dayTitles: itinerary ? (itinerary.days as { title: string }[]).map((d) => d.title) : [],
    budgetSpent: spentAny ? budget.totals.spent : null,
    budgetRemaining: spentAny ? budget.totals.remaining : null,
    packing: packing.progress,
  };
  return context;
}

/** Ensures a trip used as chat context belongs to the caller. */
async function assertTrip(userId: string, tripId: string) {
  const { rowCount } = await db().query('SELECT 1 FROM trips WHERE id = $1 AND user_id = $2', [tripId, userId]);
  if (!rowCount) throw AppError.notFound('Trip not found');
}

function titleFrom(message: string) {
  const clean = message.replace(/\s+/g, ' ').trim();
  return clean.length > 60 ? `${clean.slice(0, 57).trimEnd()}…` : clean;
}

/**
 * Sends one message to Shivi. The user's message and Shivi's reply are saved
 * together only after Gemini answers — a failed call leaves no half-saved
 * conversation, so "retry" never duplicates anything. Nothing is ever faked.
 */
export async function sendMessage(userId: string, input: ChatInput) {
  let session: ChatSession | null = null;
  let tripId: string | null = null;

  if (input.sessionId) {
    session = await getSession(userId, input.sessionId);
    tripId = session.tripId;
  }
  if (input.tripId !== undefined) {
    if (input.tripId) await assertTrip(userId, input.tripId);
    tripId = input.tripId;
  }

  const history = input.sessionId
    ? (
        await db().query<{ role: 'user' | 'model'; content: string }>(
          `SELECT role, content FROM (
             SELECT role, content, created_at, id FROM chat_messages WHERE session_id = $1
              ORDER BY created_at DESC, role ASC LIMIT $2
           ) recent ORDER BY created_at ASC, role DESC`,
          [input.sessionId, HISTORY_LIMIT],
        )
      ).rows
    : [];
  // Gemini conversations must start with a user turn.
  while (history.length && history[0].role !== 'user') history.shift();

  const context = await buildContext(userId, tripId);
  const { text } = await generateText({
    systemInstruction: buildShiviSystemInstruction(context),
    contents: [...history.map((m) => ({ role: m.role, text: m.content })), { role: 'user' as const, text: input.message }],
    temperature: 0.8,
    maxOutputTokens: 2048,
    timeoutMs: 45_000,
  });
  const reply = text.slice(0, MAX_REPLY_LENGTH);

  const saved = await withTransaction(async (client) => {
    let sessionId = session?.id;
    if (!sessionId) {
      const created = await client.query<{ id: string }>(
        'INSERT INTO chat_sessions (user_id, trip_id, title) VALUES ($1, $2, $3) RETURNING id',
        [userId, tripId, titleFrom(input.message)],
      );
      sessionId = created.rows[0].id;
    } else {
      // Touch updated_at (trigger) and record any change of trip context.
      await client.query('UPDATE chat_sessions SET trip_id = $2 WHERE id = $1', [sessionId, tripId]);
    }
    // Explicit timestamps keep user → model order stable even within one transaction.
    const userMsg = await client.query<ChatMessage>(
      `INSERT INTO chat_messages (session_id, role, content, created_at) VALUES ($1, 'user', $2, clock_timestamp())
       RETURNING id, role, content, created_at AS "createdAt"`,
      [sessionId, input.message],
    );
    const modelMsg = await client.query<ChatMessage>(
      `INSERT INTO chat_messages (session_id, role, content, created_at) VALUES ($1, 'model', $2, clock_timestamp())
       RETURNING id, role, content, created_at AS "createdAt"`,
      [sessionId, reply],
    );
    return { sessionId, userMessage: userMsg.rows[0], reply: modelMsg.rows[0] };
  });

  return { session: await getSession(userId, saved.sessionId), userMessage: saved.userMessage, reply: saved.reply };
}

export async function listSessions(userId: string): Promise<ChatSession[]> {
  const { rows } = await db().query<ChatSession>(
    `SELECT ${SESSION_COLUMNS} FROM chat_sessions s LEFT JOIN trips t ON t.id = s.trip_id
      WHERE s.user_id = $1 ORDER BY s.updated_at DESC LIMIT 100`,
    [userId],
  );
  return rows;
}

export async function getMessages(userId: string, sessionId: string) {
  const session = await getSession(userId, sessionId);
  const { rows } = await db().query<ChatMessage>(
    `SELECT id, role, content, created_at AS "createdAt" FROM chat_messages
      WHERE session_id = $1 ORDER BY created_at ASC, role DESC`,
    [sessionId],
  );
  return { session, messages: rows };
}

export async function renameSession(userId: string, sessionId: string, title: string) {
  await getSession(userId, sessionId);
  await db().query('UPDATE chat_sessions SET title = $2 WHERE id = $1', [sessionId, title]);
  return getSession(userId, sessionId);
}

export async function deleteSession(userId: string, sessionId: string) {
  const { rowCount } = await db().query('DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2', [sessionId, userId]);
  if (!rowCount) throw AppError.notFound('Conversation not found');
}
