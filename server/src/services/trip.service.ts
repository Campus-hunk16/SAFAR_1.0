import type { PoolClient } from 'pg';
import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { addDays, inclusiveDays } from '../utils/dates.js';
import { TRIP_STATUS, TRIP_SUMMARY_COLUMNS, type TripSummary } from './trip.sql.js';
import type { CreateTripInput, TripListQuery, UpdateTripInput } from '../validators/trip.validators.js';

export interface TripDetail extends TripSummary {
  destinationSlug: string | null;
  interests: string[];
  mood: string | null;
  accommodationPreference: string | null;
  transportationPreference: string | null;
  notes: string | null;
  hasItinerary: boolean;
  updatedAt: string;
}

const DETAIL_COLUMNS = `${TRIP_SUMMARY_COLUMNS},
  d.slug AS "destinationSlug", t.interests, t.mood,
  t.accommodation_preference AS "accommodationPreference",
  t.transportation_preference AS "transportationPreference",
  t.notes, EXISTS (SELECT 1 FROM itineraries it WHERE it.trip_id = t.id) AS "hasItinerary",
  t.updated_at AS "updatedAt"`;

/**
 * Keeps dates and duration consistent:
 *  - start + end  â†’ duration must equal the inclusive day count
 *  - start only   â†’ end is calculated from the duration
 *  - end only     â†’ rejected (a start date is needed)
 */
function reconcileDates(startDate: string | null, endDate: string | null, durationDays: number) {
  if (!startDate && endDate) throw AppError.validation('Add a start date as well as an end date', { startDate: ['Required when an end date is set'] });
  if (startDate && endDate) {
    if (endDate < startDate) throw AppError.validation('End date must be on or after the start date', { endDate: ['Must be on or after the start date'] });
    const span = inclusiveDays(startDate, endDate);
    if (span !== durationDays) {
      throw AppError.validation(`Your dates cover ${span} day(s) but the duration is ${durationDays}`, {
        durationDays: [`Should be ${span} to match your dates`],
      });
    }
    return { startDate, endDate };
  }
  if (startDate) return { startDate, endDate: addDays(startDate, durationDays - 1) };
  return { startDate: null, endDate: null };
}

/** Validates an optional catalogue link; returns the id or null. */
async function checkDestination(client: PoolClient, destinationId: string | null | undefined) {
  if (!destinationId) return null;
  const { rowCount } = await client.query('SELECT 1 FROM destinations WHERE id = $1 AND is_published', [destinationId]);
  if (!rowCount) throw AppError.validation('That destination is not available', { destinationId: ['Unknown destination'] });
  return destinationId;
}

/** Cheap ownership check for sub-resources (budget, expenses, packing). 404 if not the caller's trip. */
export async function assertOwnTrip(userId: string, tripId: string, client: Pick<PoolClient, 'query'> = db()) {
  const { rows } = await client.query<{ total_budget: string }>(
    'SELECT total_budget FROM trips WHERE id = $1 AND user_id = $2',
    [tripId, userId],
  );
  if (!rows[0]) throw AppError.notFound('Trip not found');
  return { totalBudget: rows[0].total_budget };
}

export async function getTrip(userId: string, tripId: string, client: Pick<PoolClient, 'query'> = db()): Promise<TripDetail> {
  // Scoped by user_id: another user's trip is indistinguishable from a missing one (404, no leak).
  const { rows } = await client.query<TripDetail>(
    `SELECT ${DETAIL_COLUMNS}
       FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
      WHERE t.id = $1 AND t.user_id = $2`,
    [tripId, userId],
  );
  if (!rows[0]) throw AppError.notFound('Trip not found');
  return rows[0];
}

export async function createTrip(userId: string, input: CreateTripInput) {
  const dates = reconcileDates(input.startDate ?? null, input.endDate ?? null, input.durationDays);
  return withTransaction(async (client) => {
    const destinationId = await checkDestination(client, input.destinationId);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO trips (user_id, destination_id, destination_name, title, starting_city, total_budget, duration_days,
                          start_date, end_date, travellers, travel_style, interests, mood,
                          accommodation_preference, transportation_preference, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
      [
        userId, destinationId, input.destinationName, input.title ?? null, input.startingCity ?? null,
        input.totalBudget, input.durationDays, dates.startDate, dates.endDate, input.travellers,
        input.travelStyle ?? null, input.interests ?? [], input.mood ?? null,
        input.accommodationPreference ?? null, input.transportationPreference ?? null, input.notes ?? null,
      ],
    );
    return getTrip(userId, rows[0].id, client);
  });
}

const COLUMN_MAP: Record<string, string> = {
  destinationName: 'destination_name',
  title: 'title',
  startingCity: 'starting_city',
  totalBudget: 'total_budget',
  travellers: 'travellers',
  travelStyle: 'travel_style',
  interests: 'interests',
  mood: 'mood',
  accommodationPreference: 'accommodation_preference',
  transportationPreference: 'transportation_preference',
  notes: 'notes',
};

export async function updateTrip(userId: string, tripId: string, input: UpdateTripInput) {
  return withTransaction(async (client) => {
    const current = await getTrip(userId, tripId, client);

    // Re-check date consistency against the merged result.
    const touchesDates = input.startDate !== undefined || input.endDate !== undefined || input.durationDays !== undefined;
    const duration = input.durationDays ?? current.durationDays;
    let startDate = input.startDate !== undefined ? input.startDate : current.startDate;
    let endDate = input.endDate !== undefined ? input.endDate : current.endDate;
    // Changing only start or duration recalculates the end date.
    if (input.endDate === undefined && (input.startDate !== undefined || input.durationDays !== undefined)) endDate = null;
    if (touchesDates) ({ startDate, endDate } = reconcileDates(startDate, endDate, duration));

    const sets: string[] = [];
    const values: unknown[] = [];
    const set = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length + 2}`);
    };
    for (const [key, column] of Object.entries(COLUMN_MAP)) {
      const value = input[key as keyof UpdateTripInput];
      if (value !== undefined) set(column, value);
    }
    if (input.destinationId !== undefined) set('destination_id', await checkDestination(client, input.destinationId));
    if (touchesDates) {
      set('duration_days', duration);
      set('start_date', startDate);
      set('end_date', endDate);
    }
    if (sets.length) {
      await client.query(`UPDATE trips SET ${sets.join(', ')} WHERE id = $1 AND user_id = $2`, [tripId, userId, ...values]);
    }
    return getTrip(userId, tripId, client);
  });
}

export async function deleteTrip(userId: string, tripId: string) {
  // Cascades to itinerary, budget, expenses, packing items and bookmarks.
  const { rowCount } = await db().query('DELETE FROM trips WHERE id = $1 AND user_id = $2', [tripId, userId]);
  if (!rowCount) throw AppError.notFound('Trip not found');
}

const SORTS: Record<TripListQuery['sort'], string> = {
  start_date: 't.start_date ASC NULLS LAST, t.created_at DESC',
  newest: 't.created_at DESC',
  budget: 't.total_budget DESC, t.created_at DESC',
};

export async function listTrips(userId: string, query: TripListQuery) {
  const params: unknown[] = [userId];
  const where = ['t.user_id = $1'];
  if (query.status) {
    params.push(query.status);
    where.push(`${TRIP_STATUS} = $${params.length}`);
  }
  if (query.q) {
    params.push(`%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(t.destination_name ILIKE $${params.length} OR t.title ILIKE $${params.length} OR t.starting_city ILIKE $${params.length})`);
  }
  if (query.saved !== undefined) {
    where.push(`${query.saved ? '' : 'NOT '}EXISTS (SELECT 1 FROM saved_trips st WHERE st.trip_id = t.id AND st.user_id = t.user_id)`);
  }
  const whereSql = where.join(' AND ');
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);

  const [rows, count] = await Promise.all([
    db().query<TripSummary>(
      `SELECT ${TRIP_SUMMARY_COLUMNS}
         FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
        WHERE ${whereSql}
        ORDER BY ${SORTS[query.sort]}
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM trips t WHERE ${whereSql}`, countParams),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}
