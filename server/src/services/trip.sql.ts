/**
 * Shared SQL for trips (used by the dashboard now, and trips/saved-trips later).
 *
 * Trip status is derived from dates at query time, so it is never stale:
 *  - no start date yet           → 'upcoming'  (still being planned)
 *  - effective end < today       → 'completed'
 *  - start ≤ today ≤ effective end → 'ongoing'
 *  - otherwise                    → 'upcoming'
 * "Effective end" is end_date, or start_date + duration − 1 when no end date is set.
 * "Today" is PostgreSQL's CURRENT_DATE (the database server's local date).
 */
export const TRIP_EFFECTIVE_END = `COALESCE(t.end_date, t.start_date + (t.duration_days - 1))`;

export const TRIP_STATUS = `
  CASE
    WHEN t.start_date IS NULL THEN 'upcoming'
    WHEN ${TRIP_EFFECTIVE_END} < CURRENT_DATE THEN 'completed'
    WHEN t.start_date <= CURRENT_DATE THEN 'ongoing'
    ELSE 'upcoming'
  END`;

/** Columns producing a TripSummary from `trips t LEFT JOIN destinations d`. */
export const TRIP_SUMMARY_COLUMNS = `
  t.id, t.title, t.destination_name AS "destinationName", t.destination_id AS "destinationId",
  t.starting_city AS "startingCity", t.start_date AS "startDate", t.end_date AS "endDate",
  t.duration_days AS "durationDays", t.total_budget AS "totalBudget", t.travellers,
  t.travel_style AS "travelStyle", ${TRIP_STATUS} AS status,
  d.country AS "country",
  (SELECT json_build_object('url', i.url, 'alt', i.alt_text, 'credit', i.credit)
     FROM destination_images i WHERE i.destination_id = t.destination_id
    ORDER BY i.is_primary DESC, i.sort_order LIMIT 1) AS image,
  EXISTS (SELECT 1 FROM saved_trips st WHERE st.trip_id = t.id AND st.user_id = t.user_id) AS "isSaved",
  t.created_at AS "createdAt"`;

export type TripStatus = 'upcoming' | 'ongoing' | 'completed';

export interface TripSummary {
  id: string;
  title: string | null;
  destinationName: string;
  destinationId: string | null;
  startingCity: string | null;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  totalBudget: string;
  travellers: number;
  travelStyle: string | null;
  status: TripStatus;
  country: string | null;
  image: { url: string; alt: string; credit: string | null } | null;
  isSaved: boolean;
  createdAt: string;
}
