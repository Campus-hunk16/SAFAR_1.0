import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { assertOwnTrip, getTrip } from './trip.service.js';
import { generateText } from './ai/gemini.client.js';
import {
  PACKING_CATEGORIES,
  aiPackingSchema,
  packingJsonSchema,
  type CreatePackingItemInput,
  type PackingCategory,
  type UpdatePackingItemInput,
} from '../validators/packing.validators.js';

export interface PackingItem {
  id: string;
  category: PackingCategory;
  name: string;
  quantity: number;
  isPacked: boolean;
  source: 'ai' | 'user';
  createdAt: string;
}

const COLUMNS = `p.id, p.category, p.name, p.quantity, p.is_packed AS "isPacked", p.source, p.created_at AS "createdAt"`;
const CATEGORY_ORDER = `array_position(ARRAY[${PACKING_CATEGORIES.map((c) => `'${c}'`).join(',')}]::text[], p.category)`;

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function listPacking(userId: string, tripId: string) {
  await assertOwnTrip(userId, tripId);
  const { rows } = await db().query<PackingItem>(
    `SELECT ${COLUMNS} FROM packing_items p WHERE p.trip_id = $1
      ORDER BY ${CATEGORY_ORDER}, p.sort_order, p.created_at`,
    [tripId],
  );
  const packed = rows.filter((r) => r.isPacked).length;
  return { items: rows, progress: { packed, total: rows.length, percent: rows.length ? Math.round((packed / rows.length) * 100) : 0 } };
}

export async function addPackingItem(userId: string, tripId: string, input: CreatePackingItemInput) {
  await assertOwnTrip(userId, tripId);
  const { rows } = await db().query<PackingItem>(
    `INSERT INTO packing_items AS p (trip_id, category, name, quantity, source, sort_order)
     VALUES ($1, $2::varchar, $3, $4, 'user',
             COALESCE((SELECT max(sort_order) + 1 FROM packing_items WHERE trip_id = $1 AND category = $2::varchar), 0))
     RETURNING ${COLUMNS}`,
    [tripId, input.category, input.name, input.quantity],
  );
  return rows[0];
}

/** Ownership via the parent trip: another user's item is a 404. */
async function assertOwnItem(userId: string, itemId: string) {
  const { rowCount } = await db().query(
    `SELECT 1 FROM packing_items p JOIN trips t ON t.id = p.trip_id WHERE p.id = $1 AND t.user_id = $2`,
    [itemId, userId],
  );
  if (!rowCount) throw AppError.notFound('Packing item not found');
}

export async function updatePackingItem(userId: string, itemId: string, input: UpdatePackingItemInput) {
  await assertOwnItem(userId, itemId);
  const map: Record<string, string> = { category: 'category', name: 'name', quantity: 'quantity', isPacked: 'is_packed' };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(map)) {
    const value = input[key as keyof UpdatePackingItemInput];
    if (value !== undefined) {
      values.push(value);
      sets.push(`${column} = $${values.length + 1}`);
    }
  }
  const { rows } = await db().query<PackingItem>(
    `UPDATE packing_items p SET ${sets.join(', ')} WHERE p.id = $1 RETURNING ${COLUMNS}`,
    [itemId, ...values],
  );
  return rows[0];
}

export async function deletePackingItem(userId: string, itemId: string) {
  const { rowCount } = await db().query(
    `DELETE FROM packing_items p USING trips t WHERE p.id = $1 AND t.id = p.trip_id AND t.user_id = $2`,
    [itemId, userId],
  );
  if (!rowCount) throw AppError.notFound('Packing item not found');
}

const SYSTEM_INSTRUCTION = `You are SAFAR's packing assistant for SOLO travellers.
Return ONLY JSON matching the schema. Rules:
- Be practical and specific to the destination, length of trip, travel style and planned activities.
- Include essentials for a solo traveller: ID and copies, emergency contacts card, power bank, basic first-aid, a small lock.
- Use the 7 categories exactly: clothing, toiletries, documents, electronics, health, accessories, other.
- Quantities must be sensible for the number of days (e.g. not 10 shirts for 3 days if laundry is easy).
- Do NOT state current or forecast weather. You may consider typical seasonal conditions for the travel month in general terms only.
- No brand names, no shopping links, no duplicates. 15–40 items total.`;

/**
 * Generates packing suggestions with Gemini and ADDS them to the checklist.
 * Items the traveller already has (same name) are skipped; nothing they added
 * or ticked is changed or removed.
 */
export async function generatePacking(userId: string, tripId: string) {
  const trip = await getTrip(userId, tripId);
  const [destination, activities, existing] = await Promise.all([
    trip.destinationId
      ? db().query(`SELECT best_time_to_visit, activities, travel_tips FROM destinations WHERE id = $1`, [trip.destinationId])
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    db().query<{ title: string }>(
      `SELECT DISTINCT a.title FROM itinerary_activities a
         JOIN itinerary_days d ON d.id = a.day_id JOIN itineraries i ON i.id = d.itinerary_id
        WHERE i.trip_id = $1 AND a.category IN ('activity', 'sightseeing') LIMIT 25`,
      [tripId],
    ),
    db().query<{ name: string }>('SELECT name FROM packing_items WHERE trip_id = $1', [tripId]),
  ]);
  const d = destination.rows[0] as { best_time_to_visit?: string; activities?: string[]; travel_tips?: string[] } | undefined;
  const month = trip.startDate
    ? new Date(`${trip.startDate}T00:00:00Z`).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' })
    : null;

  const prompt = [
    `Create a packing checklist for a ${trip.durationDays}-day trip to ${trip.destinationName}${trip.country ? `, ${trip.country}` : ''}.`,
    `- Travellers: ${trip.travellers}${trip.travellers === 1 ? ' (solo)' : ''}`,
    `- Travel month: ${month ?? 'not fixed yet'}`,
    `- Travel style: ${trip.travelStyle ?? 'not specified'}; mood: ${trip.mood ?? 'not specified'}`,
    `- Stay: ${trip.accommodationPreference?.replace(/_/g, ' ') ?? 'not specified'}; transport: ${trip.transportationPreference ?? 'not specified'}`,
    `- Interests: ${trip.interests.join(', ') || 'not specified'}`,
    activities.rows.length ? `- Planned activities: ${activities.rows.map((r) => r.title).join('; ')}` : null,
    d?.best_time_to_visit ? `- Destination guide, best time to visit: ${d.best_time_to_visit}` : null,
    d?.travel_tips?.length ? `- Destination tips: ${d.travel_tips.join('; ')}` : null,
    trip.notes ? `- Traveller's notes: ${trip.notes}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  let items: { category: PackingCategory; name: string; quantity: number }[] | null = null;
  let feedback = '';
  for (let attempt = 1; attempt <= 2 && !items; attempt++) {
    const { text } = await generateText({
      systemInstruction: SYSTEM_INSTRUCTION,
      contents: prompt + feedback,
      jsonSchema: packingJsonSchema as unknown as Record<string, unknown>,
      temperature: 0.4,
      timeoutMs: 60_000,
    });
    try {
      const parsed = aiPackingSchema.safeParse(JSON.parse(text));
      if (parsed.success) items = parsed.data.items;
      else feedback = `\n\nYour previous answer was invalid (${parsed.error.issues[0]?.message}). Return 15–40 valid items.`;
    } catch {
      feedback = '\n\nYour previous answer was not valid JSON. Return only the JSON object.';
    }
  }
  if (!items) {
    if (env.NODE_ENV === 'development') console.warn('[packing] rejected AI output');
    throw new AppError(502, 'AI_INVALID_RESPONSE', "The AI couldn't put together a packing list right now. Please try again.");
  }

  // De-duplicate against the existing list and within the AI answer itself.
  const seen = new Set(existing.rows.map((r) => normalise(r.name)));
  const fresh = items.filter((i) => {
    const key = normalise(i.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  await withTransaction(async (client) => {
    for (const [index, item] of fresh.entries()) {
      await client.query(
        `INSERT INTO packing_items (trip_id, category, name, quantity, source, sort_order)
         VALUES ($1, $2, $3, $4, 'ai', $5)`,
        [tripId, item.category, item.name, item.quantity, 1000 + index],
      );
    }
  });

  return { added: fresh.length, skippedDuplicates: items.length - fresh.length, ...(await listPacking(userId, tripId)) };
}
