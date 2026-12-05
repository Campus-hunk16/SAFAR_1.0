import { db } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { assertOwnTrip } from './trip.service.js';
import { TRIP_SUMMARY_COLUMNS, type TripSummary } from './trip.sql.js';

export interface SavedTrip extends TripSummary {
  savedId: string;
  savedAt: string;
}

/** The caller's bookmarked trips, most recently saved first. */
export async function listSavedTrips(userId: string): Promise<SavedTrip[]> {
  const { rows } = await db().query<SavedTrip>(
    `SELECT ${TRIP_SUMMARY_COLUMNS}, s.id AS "savedId", s.created_at AS "savedAt"
       FROM saved_trips s
       JOIN trips t ON t.id = s.trip_id AND t.user_id = $1
       LEFT JOIN destinations d ON d.id = t.destination_id
      WHERE s.user_id = $1
      ORDER BY s.created_at DESC`,
    [userId],
  );
  return rows;
}

/** Bookmarks one of the caller's OWN trips. Idempotent. */
export async function saveTrip(userId: string, tripId: string) {
  await assertOwnTrip(userId, tripId);
  const { rows } = await db().query<{ id: string; tripId: string; createdAt: string }>(
    `INSERT INTO saved_trips (user_id, trip_id) VALUES ($1, $2)
     ON CONFLICT (user_id, trip_id) DO UPDATE SET trip_id = EXCLUDED.trip_id
     RETURNING id, trip_id AS "tripId", created_at AS "createdAt"`,
    [userId, tripId],
  );
  return { ...rows[0], isSaved: true };
}

/** Removes a bookmark by its own id or by the trip id. Scoped to the caller. */
export async function unsaveTrip(userId: string, id: string) {
  const { rowCount } = await db().query(
    'DELETE FROM saved_trips WHERE user_id = $1 AND (id = $2 OR trip_id = $2)',
    [userId, id],
  );
  if (!rowCount) throw AppError.notFound('Saved trip not found');
  return { isSaved: false };
}
