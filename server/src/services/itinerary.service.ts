import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { addDays } from '../utils/dates.js';
import { env } from '../config/env.js';
import { getTrip } from './trip.service.js';
import { generateText } from './ai/gemini.client.js';
import {
  aiItinerarySchema,
  findItineraryProblems,
  itineraryJsonSchema,
  type AiItinerary,
} from './ai/itinerary.schema.js';
import { ITINERARY_SYSTEM_INSTRUCTION, buildItineraryPrompt, type ItineraryContext } from './ai/itinerary.prompt.js';

const MAX_ATTEMPTS = 2;

/** Gathers the trip, the traveller's profile and catalogue facts for the prompt. */
async function loadContext(userId: string, tripId: string): Promise<ItineraryContext> {
  const trip = await getTrip(userId, tripId);
  const [profile, destination] = await Promise.all([
    db().query(
      `SELECT p.travel_personality, pr.travel_pace, COALESCE(pr.interests, '{}') AS interests
         FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN preferences pr ON pr.user_id = u.id
        WHERE u.id = $1`,
      [userId],
    ),
    trip.destinationId
      ? db().query(
          `SELECT country, state, description, attractions, activities, food_recommendations, travel_tips, best_time_to_visit
             FROM destinations WHERE id = $1`,
          [trip.destinationId],
        )
      : Promise.resolve({ rows: [] as Record<string, never>[] }),
  ]);
  const p = profile.rows[0] ?? {};
  const d = destination.rows[0] as Record<string, unknown> | undefined;
  return {
    trip: {
      destinationName: trip.destinationName,
      startingCity: trip.startingCity,
      totalBudget: Number(trip.totalBudget),
      durationDays: trip.durationDays,
      startDate: trip.startDate,
      travellers: trip.travellers,
      travelStyle: trip.travelStyle,
      interests: trip.interests,
      mood: trip.mood,
      accommodationPreference: trip.accommodationPreference,
      transportationPreference: trip.transportationPreference,
      notes: trip.notes,
    },
    traveller: {
      personality: p.travel_personality ?? null,
      pace: p.travel_pace ?? 'balanced',
      profileInterests: p.interests ?? [],
    },
    destination: d
      ? {
          country: d.country as string,
          state: d.state as string | null,
          description: d.description as string,
          attractions: d.attractions as string[],
          activities: d.activities as string[],
          foodRecommendations: d.food_recommendations as string[],
          travelTips: d.travel_tips as string[],
          bestTimeToVisit: d.best_time_to_visit as string | null,
        }
      : null,
  };
}

/**
 * Asks Gemini for a structured itinerary, then validates it twice: shape (Zod)
 * and business rules (day count, slots, pace, budget, no repeats). Problems are
 * sent back to Gemini for one corrected attempt. Nothing invalid is saved.
 */
export async function generateItinerary(userId: string, tripId: string) {
  const ctx = await loadContext(userId, tripId);
  let problems: string[] = [];
  let valid: AiItinerary | null = null;
  let usedModel = env.GEMINI_MODEL;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !valid; attempt++) {
    const { text, model } = await generateText({
      systemInstruction: ITINERARY_SYSTEM_INSTRUCTION,
      contents: buildItineraryPrompt(ctx, problems),
      jsonSchema: itineraryJsonSchema as unknown as Record<string, unknown>,
      temperature: 0.6,
      timeoutMs: 90_000,
    });
    usedModel = model;

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      problems = ['The response was not valid JSON. Return only the JSON object.'];
      continue;
    }
    const parsed = aiItinerarySchema.safeParse(json);
    if (!parsed.success) {
      problems = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);
      continue;
    }
    problems = findItineraryProblems(parsed.data, {
      durationDays: ctx.trip.durationDays,
      totalBudget: ctx.trip.totalBudget,
      pace: ctx.traveller.pace,
    });
    if (!problems.length) valid = parsed.data;
  }

  if (!valid) {
    if (env.NODE_ENV === 'development') console.warn('[itinerary] rejected AI output:', problems);
    throw new AppError(
      502,
      'AI_INVALID_RESPONSE',
      "The AI planner couldn't produce a realistic plan for this trip. Please try again, or adjust the budget or duration.",
    );
  }

  await saveItinerary(tripId, valid, ctx.trip.startDate, usedModel);
  return getItinerary(userId, tripId);
}

/** Replaces the trip's itinerary (days and activities) in one transaction. */
async function saveItinerary(tripId: string, it: AiItinerary, startDate: string | null, model: string | null) {
  const total = it.days.reduce((sum, d) => sum + d.estimatedCost, 0);
  await withTransaction(async (client) => {
    await client.query('DELETE FROM itineraries WHERE trip_id = $1', [tripId]); // cascades to days/activities
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO itineraries (trip_id, summary, total_estimated_cost, model, raw_response)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tripId, it.summary, total, model, model ? JSON.stringify(it) : null],
    );
    const itineraryId = rows[0].id;
    for (const [i, day] of it.days.entries()) {
      const { rows: dayRows } = await client.query<{ id: string }>(
        `INSERT INTO itinerary_days (itinerary_id, day_number, day_date, title, estimated_cost, travel_tips, alternatives)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [itineraryId, i + 1, startDate ? addDays(startDate, i) : null, day.title, day.estimatedCost, day.travelTips, day.alternatives],
      );
      const slotOrder = { morning: 0, afternoon: 1, evening: 2 };
      const ordered = [...day.activities].sort((a, b) => slotOrder[a.timeOfDay] - slotOrder[b.timeOfDay]);
      for (const [j, a] of ordered.entries()) {
        await client.query(
          `INSERT INTO itinerary_activities (day_id, time_of_day, title, description, place_name, category, estimated_cost, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [dayRows[0].id, a.timeOfDay, a.title, a.description || null, a.placeName || null, a.category, a.estimatedCost, j],
        );
      }
    }
  });
}

export async function getItinerary(userId: string, tripId: string) {
  await getTrip(userId, tripId); // ownership check (404 otherwise)
  const { rows } = await db().query(
    `SELECT it.id, it.summary, it.total_estimated_cost AS "totalEstimatedCost", it.model,
            it.generated_at AS "generatedAt", it.updated_at AS "updatedAt",
            COALESCE((
              SELECT json_agg(json_build_object(
                       'id', d.id, 'dayNumber', d.day_number, 'date', d.day_date, 'title', d.title,
                       'estimatedCost', d.estimated_cost, 'travelTips', d.travel_tips, 'alternatives', d.alternatives,
                       'activities', COALESCE((
                         SELECT json_agg(json_build_object(
                                  'id', a.id, 'timeOfDay', a.time_of_day, 'title', a.title, 'description', a.description,
                                  'placeName', a.place_name, 'category', a.category, 'estimatedCost', a.estimated_cost)
                                ORDER BY a.sort_order)
                           FROM itinerary_activities a WHERE a.day_id = d.id), '[]'))
                     ORDER BY d.day_number)
                FROM itinerary_days d WHERE d.itinerary_id = it.id), '[]') AS days
       FROM itineraries it WHERE it.trip_id = $1`,
    [tripId],
  );
  return rows[0] ?? null;
}

/**
 * Saves a traveller's manual edits. The structure is validated, but budget and
 * repetition rules are not enforced — it's their plan. Day count must still
 * match the trip so dates line up.
 */
export async function updateItinerary(userId: string, tripId: string, input: AiItinerary) {
  const trip = await getTrip(userId, tripId);
  if (input.days.length !== trip.durationDays) {
    throw AppError.validation(`This trip is ${trip.durationDays} day(s) long`, {
      days: [`Expected ${trip.durationDays} day(s), got ${input.days.length}`],
    });
  }
  const current = await getItinerary(userId, tripId);
  await saveItinerary(tripId, input, trip.startDate, current?.model ?? null);
  return getItinerary(userId, tripId);
}
