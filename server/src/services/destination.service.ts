import { db } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import type { DestinationQuery } from '../validators/destination.validators.js';

export interface DestinationCard {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  country: string;
  shortDescription: string;
  budgetLevel: string;
  estDailyBudgetMin: string | null; // NUMERIC arrives as string — exact, no float rounding
  estDailyBudgetMax: string | null;
  bestTimeToVisit: string | null;
  categories: { name: string; slug: string }[];
  image: { url: string; alt: string; credit: string | null } | null;
  favoriteCount: number;
  isFavorite?: boolean;
}

/** SELECT list producing a DestinationCard from a `destinations d` row. Reused by other services. */
export const DESTINATION_CARD_COLUMNS = `
  d.id, d.name, d.slug, d.city, d.state, d.country,
  d.short_description AS "shortDescription", d.budget_level AS "budgetLevel",
  d.est_daily_budget_min AS "estDailyBudgetMin", d.est_daily_budget_max AS "estDailyBudgetMax",
  d.best_time_to_visit AS "bestTimeToVisit",
  COALESCE((SELECT json_agg(json_build_object('name', c.name, 'slug', c.slug) ORDER BY c.sort_order)
              FROM destination_category_map m JOIN destination_categories c ON c.id = m.category_id
             WHERE m.destination_id = d.id), '[]') AS categories,
  (SELECT json_build_object('url', i.url, 'alt', i.alt_text, 'credit', i.credit)
     FROM destination_images i WHERE i.destination_id = d.id
    ORDER BY i.is_primary DESC, i.sort_order LIMIT 1) AS image,
  (SELECT count(*)::int FROM favorite_destinations f WHERE f.destination_id = d.id) AS "favoriteCount"`;

/** `isFavorite` for the current user, or false for anonymous visitors. `$ref` is the user-id parameter. */
const isFavoriteColumn = (ref: string | null) =>
  ref
    ? `EXISTS (SELECT 1 FROM favorite_destinations uf WHERE uf.user_id = ${ref} AND uf.destination_id = d.id) AS "isFavorite"`
    : `false AS "isFavorite"`;

const SORTS: Record<DestinationQuery['sort'], string> = {
  popular: `"favoriteCount" DESC, d.name`,
  name: `d.name`,
  budget_low: `d.est_daily_budget_min ASC NULLS LAST, d.name`,
  budget_high: `d.est_daily_budget_max DESC NULLS LAST, d.name`,
};

/** Escapes LIKE wildcards so a search for "50%" matches literally. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Search + filter published destinations. Every user value is passed as a
 * bound parameter ($n); only fixed SQL fragments are concatenated.
 */
export async function listDestinations(query: DestinationQuery, userId?: string) {
  const params: unknown[] = [];
  const p = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const where: string[] = ['d.is_published'];

  if (query.q) {
    const term = p(`%${likeEscape(query.q)}%`);
    where.push(`(d.name ILIKE ${term} OR d.city ILIKE ${term} OR d.state ILIKE ${term} OR d.country ILIKE ${term})`);
  }
  if (query.city) where.push(`lower(d.city) = lower(${p(query.city)})`);
  if (query.state) where.push(`lower(d.state) = lower(${p(query.state)})`);
  if (query.country) where.push(`lower(d.country) = lower(${p(query.country)})`);
  if (query.category?.length) {
    where.push(`EXISTS (SELECT 1 FROM destination_category_map m JOIN destination_categories c ON c.id = m.category_id
                        WHERE m.destination_id = d.id AND c.slug = ANY(${p(query.category)}::text[]))`);
  }
  if (query.budget?.length) where.push(`d.budget_level = ANY(${p(query.budget)}::text[])`);
  if (query.personality) where.push(`${p(query.personality)} = ANY(d.personalities)`);
  if (query.interests?.length) where.push(`d.interests && ${p(query.interests)}::text[]`);
  if (query.style?.length) where.push(`d.travel_styles && ${p(query.style.map((s) => s.toLowerCase()))}::text[]`);

  const whereSql = where.join(' AND ');
  const filterParams = [...params];
  const userRef = userId ? p(userId) : null;
  const limitRef = p(query.limit);
  const offsetRef = p((query.page - 1) * query.limit);

  const [rows, count] = await Promise.all([
    db().query<DestinationCard>(
      `SELECT ${DESTINATION_CARD_COLUMNS}, ${isFavoriteColumn(userRef)}
         FROM destinations d
        WHERE ${whereSql}
        ORDER BY ${SORTS[query.sort]}
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM destinations d WHERE ${whereSql}`, filterParams),
  ]);
  const total = count.rows[0].total;
  return {
    items: rows.rows,
    meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
  };
}

/** Full destination page data, looked up by UUID or slug. Unpublished → 404. */
export async function getDestination(idOrSlug: string, userId?: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const params: unknown[] = [idOrSlug];
  if (userId) params.push(userId);
  const { rows } = await db().query(
    `SELECT ${DESTINATION_CARD_COLUMNS}, ${isFavoriteColumn(userId ? '$2' : null)},
            d.description, d.attractions, d.activities,
            d.food_recommendations AS "foodRecommendations", d.travel_tips AS "travelTips",
            d.personalities, d.interests, d.travel_styles AS "travelStyles",
            COALESCE((SELECT json_agg(json_build_object('url', i.url, 'alt', i.alt_text, 'credit', i.credit)
                                      ORDER BY i.is_primary DESC, i.sort_order)
                        FROM destination_images i WHERE i.destination_id = d.id), '[]') AS images
       FROM destinations d
      WHERE d.is_published AND ${isUuid ? 'd.id = $1::uuid' : 'd.slug = $1'}`,
    params,
  );
  const destination = rows[0];
  if (!destination) throw AppError.notFound('Destination not found');
  return { ...destination, related: await getRelated(destination.id, destination.country) };
}

/** Up to 3 destinations sharing the most categories (then same country, then popularity). */
async function getRelated(destinationId: string, country: string): Promise<DestinationCard[]> {
  const { rows } = await db().query<DestinationCard>(
    `SELECT ${DESTINATION_CARD_COLUMNS},
            (SELECT count(*) FROM destination_category_map a
               JOIN destination_category_map b ON b.category_id = a.category_id
              WHERE a.destination_id = d.id AND b.destination_id = $1) AS shared
       FROM destinations d
      WHERE d.is_published AND d.id <> $1
      ORDER BY shared DESC, (lower(d.country) = lower($2)) DESC, "favoriteCount" DESC, d.name
      LIMIT 3`,
    [destinationId, country],
  );
  return rows.map(({ shared, ...card }: DestinationCard & { shared?: unknown }) => card);
}

/** Values for Discover's filter dropdowns, derived from published destinations. */
export async function getFacets() {
  const { rows } = await db().query(
    `SELECT
       COALESCE((SELECT json_agg(x ORDER BY x) FROM (SELECT DISTINCT country AS x FROM destinations WHERE is_published) s), '[]') AS countries,
       COALESCE((SELECT json_agg(x ORDER BY x) FROM (SELECT DISTINCT state AS x FROM destinations WHERE is_published AND state IS NOT NULL) s), '[]') AS states,
       COALESCE((SELECT json_agg(x ORDER BY x) FROM (SELECT DISTINCT unnest(travel_styles) AS x FROM destinations WHERE is_published) s), '[]') AS "travelStyles"`,
  );
  return rows[0] as { countries: string[]; states: string[]; travelStyles: string[] };
}

export async function listCategories() {
  const { rows } = await db().query(
    `SELECT c.id, c.name, c.slug, c.description, c.icon,
            (SELECT count(*)::int FROM destination_category_map m
               JOIN destinations d ON d.id = m.destination_id AND d.is_published
              WHERE m.category_id = c.id) AS "destinationCount"
       FROM destination_categories c
      ORDER BY c.sort_order, c.name`,
  );
  return rows;
}

// ---------------------------------------------------------------- favourites

async function assertPublished(destinationId: string) {
  const { rowCount } = await db().query('SELECT 1 FROM destinations WHERE id = $1 AND is_published', [destinationId]);
  if (!rowCount) throw AppError.notFound('Destination not found');
}

/** Idempotent: favouriting twice is fine. */
export async function addFavorite(userId: string, destinationId: string) {
  await assertPublished(destinationId);
  await db().query(
    'INSERT INTO favorite_destinations (user_id, destination_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [userId, destinationId],
  );
  return { destinationId, isFavorite: true };
}

/** Idempotent: removing a non-favourite is fine. Scoped to the user's own row. */
export async function removeFavorite(userId: string, destinationId: string) {
  await db().query('DELETE FROM favorite_destinations WHERE user_id = $1 AND destination_id = $2', [userId, destinationId]);
  return { destinationId, isFavorite: false };
}

export async function listFavorites(userId: string) {
  const { rows } = await db().query<DestinationCard>(
    `SELECT ${DESTINATION_CARD_COLUMNS}, true AS "isFavorite"
       FROM favorite_destinations f JOIN destinations d ON d.id = f.destination_id
      WHERE f.user_id = $1 AND d.is_published
      ORDER BY f.created_at DESC`,
    [userId],
  );
  return rows;
}
