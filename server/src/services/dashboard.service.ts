import { db } from '../database/db.js';
import { DESTINATION_CARD_COLUMNS, type DestinationCard } from './destination.service.js';
import { TRIP_EFFECTIVE_END, TRIP_STATUS, TRIP_SUMMARY_COLUMNS, type TripSummary } from './trip.sql.js';

const PERSONALITY_LABELS: Record<string, string> = {
  peaceful_explorer: 'Peaceful Explorer',
  social_traveler: 'Social Traveler',
  adventure_seeker: 'Adventure Seeker',
  luxury_flyer: 'Luxury Flyer',
};

export interface Recommendation extends DestinationCard {
  reasons: string[];
  score: number;
}

/**
 * Personalised recommendations — a transparent, rule-based score (no AI call):
 *   +3  destination suits the user's travel personality
 *   +2  per shared interest
 *   +2  same budget level (+1 if one level away)
 *   +5  an active admin recommendation targets this user's personality/interests
 * Ties fall back to popularity, then name. Each result explains *why* it was picked.
 */
async function getRecommendations(userId: string, limit: number): Promise<Recommendation[]> {
  const { rows } = await db().query(
    `WITH me AS (
       SELECT p.travel_personality AS personality,
              COALESCE(pr.interests, '{}') AS interests,
              pr.preferred_budget AS budget
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN preferences pr ON pr.user_id = u.id
        WHERE u.id = $1
     ),
     scored AS (
       SELECT d.id,
              (me.personality IS NOT NULL AND me.personality = ANY(d.personalities)) AS personality_match,
              ARRAY(SELECT unnest(d.interests) INTERSECT SELECT unnest(me.interests) ORDER BY 1) AS shared_interests,
              CASE
                WHEN me.budget IS NULL THEN 0
                WHEN d.budget_level = me.budget THEN 2
                WHEN abs(array_position(ARRAY['budget','moderate','premium','luxury'], d.budget_level)
                       - array_position(ARRAY['budget','moderate','premium','luxury'], me.budget)) = 1 THEN 1
                ELSE 0
              END AS budget_score,
              (SELECT r.title FROM recommendations r
                WHERE r.destination_id = d.id AND r.is_active
                  AND (r.personality IS NULL OR r.personality = me.personality)
                  AND (r.interest IS NULL OR r.interest = ANY(me.interests))
                ORDER BY r.priority DESC LIMIT 1) AS curated_title
         FROM destinations d CROSS JOIN me
        WHERE d.is_published
     )
     SELECT ${DESTINATION_CARD_COLUMNS},
            EXISTS (SELECT 1 FROM favorite_destinations uf WHERE uf.user_id = $1 AND uf.destination_id = d.id) AS "isFavorite",
            s.personality_match AS "personalityMatch",
            s.shared_interests AS "sharedInterests",
            s.budget_score AS "budgetScore",
            s.curated_title AS "curatedTitle",
            (CASE WHEN s.personality_match THEN 3 ELSE 0 END
              + 2 * cardinality(s.shared_interests)
              + s.budget_score
              + CASE WHEN s.curated_title IS NOT NULL THEN 5 ELSE 0 END) AS score,
            (SELECT travel_personality FROM user_profiles WHERE user_id = $1) AS "userPersonality",
            (SELECT preferred_budget FROM preferences WHERE user_id = $1) AS "userBudget"
       FROM scored s JOIN destinations d ON d.id = s.id
      ORDER BY score DESC, "favoriteCount" DESC, d.name
      LIMIT $2`,
    [userId, limit],
  );

  return rows.map((r) => {
    const reasons: string[] = [];
    if (r.curatedTitle) reasons.push(r.curatedTitle);
    if (r.personalityMatch) reasons.push(`Suits your ${PERSONALITY_LABELS[r.userPersonality] ?? 'travel'} style`);
    if (r.sharedInterests.length) reasons.push(`Great for ${r.sharedInterests.slice(0, 2).join(' & ')}`);
    if (r.budgetScore === 2) reasons.push(`Fits your ${r.userBudget} budget`);
    if (!reasons.length) reasons.push('Popular with solo travellers');
    // Strip the scoring helper columns; keep the public card shape.
    const { personalityMatch, sharedInterests, budgetScore, curatedTitle, userPersonality, userBudget, score, ...card } = r;
    return { ...(card as DestinationCard), reasons, score: Number(score) };
  });
}

export interface DashboardData {
  stats: {
    totalTrips: number;
    upcomingTrips: number;
    completedTrips: number;
    citiesExplored: number;
    countriesExplored: number;
    favoriteDestinations: number;
    savedTrips: number;
  };
  upcomingTrips: TripSummary[];
  recentTrips: TripSummary[];
  savedTrips: TripSummary[];
  favoriteDestinations: DestinationCard[];
  recommendations: Recommendation[];
}

/** Everything the dashboard needs, scoped strictly to `userId`. */
export async function getDashboard(userId: string): Promise<DashboardData> {
  const q = db();
  const [stats, upcoming, recent, saved, favorites, recommendations] = await Promise.all([
    q.query(
      `WITH t AS (
         SELECT t.*, ${TRIP_STATUS} AS status, d.city AS d_city, d.country AS d_country
           FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
          WHERE t.user_id = $1
       )
       SELECT count(*)::int AS "totalTrips",
              count(*) FILTER (WHERE status IN ('upcoming', 'ongoing'))::int AS "upcomingTrips",
              count(*) FILTER (WHERE status = 'completed')::int AS "completedTrips",
              count(DISTINCT lower(COALESCE(d_city, destination_name))) FILTER (WHERE status = 'completed')::int AS "citiesExplored",
              count(DISTINCT lower(d_country)) FILTER (WHERE status = 'completed')::int AS "countriesExplored",
              (SELECT count(*)::int FROM favorite_destinations WHERE user_id = $1) AS "favoriteDestinations",
              (SELECT count(*)::int FROM saved_trips WHERE user_id = $1) AS "savedTrips"
         FROM t`,
      [userId],
    ),
    q.query<TripSummary>(
      `SELECT ${TRIP_SUMMARY_COLUMNS}
         FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
        WHERE t.user_id = $1 AND ${TRIP_STATUS} IN ('upcoming', 'ongoing')
        ORDER BY t.start_date ASC NULLS LAST, t.created_at DESC
        LIMIT 4`,
      [userId],
    ),
    q.query<TripSummary>(
      `SELECT ${TRIP_SUMMARY_COLUMNS}
         FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
        WHERE t.user_id = $1 AND ${TRIP_STATUS} = 'completed'
        ORDER BY ${TRIP_EFFECTIVE_END} DESC
        LIMIT 4`,
      [userId],
    ),
    q.query<TripSummary>(
      `SELECT ${TRIP_SUMMARY_COLUMNS}
         FROM saved_trips s
         JOIN trips t ON t.id = s.trip_id AND t.user_id = $1
         LEFT JOIN destinations d ON d.id = t.destination_id
        WHERE s.user_id = $1
        ORDER BY s.created_at DESC
        LIMIT 4`,
      [userId],
    ),
    q.query<DestinationCard>(
      `SELECT ${DESTINATION_CARD_COLUMNS}, true AS "isFavorite"
         FROM favorite_destinations f JOIN destinations d ON d.id = f.destination_id
        WHERE f.user_id = $1 AND d.is_published
        ORDER BY f.created_at DESC
        LIMIT 4`,
      [userId],
    ),
    getRecommendations(userId, 4),
  ]);

  return {
    stats: stats.rows[0],
    upcomingTrips: upcoming.rows,
    recentTrips: recent.rows,
    savedTrips: saved.rows,
    favoriteDestinations: favorites.rows,
    recommendations,
  };
}
