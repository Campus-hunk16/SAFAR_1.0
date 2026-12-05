import type { PoolClient } from 'pg';
import { db, withTransaction } from '../../database/db.js';
import { AppError } from '../../utils/AppError.js';
import { DESTINATION_CARD_COLUMNS } from '../destination.service.js';
import { logAdminAction, type AuditContext } from './audit.js';
import type { z } from 'zod';
import type {
  CategoryInput,
  DestinationInput,
  RecommendationInput,
  adminDestinationQuerySchema,
} from '../../validators/admin.validators.js';

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'item';
}

/** Returns `base`, or base-2, base-3… — the first slug not used by another row. */
async function uniqueSlug(client: Pick<PoolClient, 'query'>, table: 'destinations' | 'destination_categories', base: string, exceptId?: string) {
  for (let i = 1; i < 100; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const { rowCount } = await client.query(`SELECT 1 FROM ${table} WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2)`, [candidate, exceptId ?? null]);
    if (!rowCount) return candidate;
  }
  throw AppError.conflict('Could not create a unique slug — please set one manually.');
}

// ---------------------------------------------------------------- destinations

export async function listDestinationsAdmin(query: z.infer<typeof adminDestinationQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.q) {
    params.push(`%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(d.name ILIKE $1 OR d.city ILIKE $1 OR d.state ILIKE $1 OR d.country ILIKE $1)`);
  }
  if (query.published !== undefined) {
    params.push(query.published);
    where.push(`d.is_published = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT ${DESTINATION_CARD_COLUMNS}, d.is_published AS "isPublished", d.updated_at AS "updatedAt",
              (SELECT count(*)::int FROM trips t WHERE t.destination_id = d.id) AS "tripCount"
         FROM destinations d ${whereSql}
        ORDER BY d.updated_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM destinations d ${whereSql}`, countParams),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

export async function getDestinationAdmin(id: string, client: Pick<PoolClient, 'query'> = db()) {
  const { rows } = await client.query(
    `SELECT d.id, d.name, d.slug, d.city, d.state, d.country, d.short_description AS "shortDescription", d.description,
            d.budget_level AS "budgetLevel", d.est_daily_budget_min AS "estDailyBudgetMin", d.est_daily_budget_max AS "estDailyBudgetMax",
            d.best_time_to_visit AS "bestTimeToVisit", d.attractions, d.activities, d.food_recommendations AS "foodRecommendations",
            d.travel_tips AS "travelTips", d.personalities, d.interests, d.travel_styles AS "travelStyles", d.is_published AS "isPublished",
            COALESCE((SELECT array_agg(m.category_id) FROM destination_category_map m WHERE m.destination_id = d.id), '{}') AS "categoryIds",
            COALESCE((SELECT json_agg(json_build_object('url', i.url, 'alt', i.alt_text, 'credit', i.credit) ORDER BY i.is_primary DESC, i.sort_order)
                        FROM destination_images i WHERE i.destination_id = d.id), '[]') AS images,
            d.created_at AS "createdAt", d.updated_at AS "updatedAt"
       FROM destinations d WHERE d.id = $1`,
    [id],
  );
  if (!rows[0]) throw AppError.notFound('Destination not found');
  return rows[0];
}

async function writeDestinationChildren(client: PoolClient, id: string, input: DestinationInput) {
  if (input.categoryIds.length) {
    const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM destination_categories WHERE id = ANY($1::uuid[])', [input.categoryIds]);
    if (rows[0].n !== new Set(input.categoryIds).size) throw AppError.validation('Unknown category', { categoryIds: ['One or more categories do not exist'] });
  }
  await client.query('DELETE FROM destination_category_map WHERE destination_id = $1', [id]);
  await client.query(
    `INSERT INTO destination_category_map (destination_id, category_id) SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING`,
    [id, input.categoryIds],
  );
  await client.query('DELETE FROM destination_images WHERE destination_id = $1', [id]);
  for (const [i, img] of input.images.entries()) {
    await client.query(
      `INSERT INTO destination_images (destination_id, url, alt_text, credit, sort_order, is_primary) VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, img.url, img.alt, img.credit ?? null, i, i === 0],
    );
  }
}

const destinationValues = (d: DestinationInput) => [
  d.name, d.city ?? null, d.state ?? null, d.country, d.shortDescription, d.description, d.budgetLevel,
  d.estDailyBudgetMin ?? null, d.estDailyBudgetMax ?? null, d.bestTimeToVisit ?? null,
  d.attractions, d.activities, d.foodRecommendations, d.travelTips, d.personalities, d.interests, d.travelStyles, d.isPublished,
];

export async function createDestination(ctx: AuditContext, input: DestinationInput) {
  return withTransaction(async (client) => {
    const slug = await uniqueSlug(client, 'destinations', input.slug ?? slugify(input.name));
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO destinations (name, city, state, country, short_description, description, budget_level,
         est_daily_budget_min, est_daily_budget_max, best_time_to_visit, attractions, activities, food_recommendations,
         travel_tips, personalities, interests, travel_styles, is_published, slug, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
      [...destinationValues(input), slug, ctx.adminId],
    );
    const id = rows[0].id;
    await writeDestinationChildren(client, id, input);
    await logAdminAction(ctx, 'destination.create', 'destination', id, { name: input.name, slug }, client);
    return getDestinationAdmin(id, client);
  });
}

export async function updateDestination(ctx: AuditContext, id: string, input: DestinationInput) {
  return withTransaction(async (client) => {
    const current = await client.query<{ slug: string }>('SELECT slug FROM destinations WHERE id = $1 FOR UPDATE', [id]);
    if (!current.rows[0]) throw AppError.notFound('Destination not found');
    const slug = input.slug ? await uniqueSlug(client, 'destinations', input.slug, id) : current.rows[0].slug;
    await client.query(
      `UPDATE destinations SET name=$1, city=$2, state=$3, country=$4, short_description=$5, description=$6, budget_level=$7,
         est_daily_budget_min=$8, est_daily_budget_max=$9, best_time_to_visit=$10, attractions=$11, activities=$12,
         food_recommendations=$13, travel_tips=$14, personalities=$15, interests=$16, travel_styles=$17, is_published=$18, slug=$19
       WHERE id = $20`,
      [...destinationValues(input), slug, id],
    );
    await writeDestinationChildren(client, id, input);
    await logAdminAction(ctx, 'destination.update', 'destination', id, { name: input.name, slug, isPublished: input.isPublished }, client);
    return getDestinationAdmin(id, client);
  });
}

/** Deletes a destination. Trips keep their typed destination name (link set to NULL); favourites are removed. */
export async function deleteDestination(ctx: AuditContext, id: string) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ name: string }>('DELETE FROM destinations WHERE id = $1 RETURNING name', [id]);
    if (!rows[0]) throw AppError.notFound('Destination not found');
    await logAdminAction(ctx, 'destination.delete', 'destination', id, { name: rows[0].name }, client);
  });
}

// ---------------------------------------------------------------- categories

const CATEGORY_COLUMNS = `c.id, c.name, c.slug, c.description, c.icon, c.sort_order AS "sortOrder",
  (SELECT count(*)::int FROM destination_category_map m WHERE m.category_id = c.id) AS "destinationCount"`;

export async function listCategoriesAdmin() {
  const { rows } = await db().query(`SELECT ${CATEGORY_COLUMNS} FROM destination_categories c ORDER BY c.sort_order, c.name`);
  return rows;
}

async function assertUniqueCategoryName(client: Pick<PoolClient, 'query'>, name: string, exceptId?: string) {
  const { rowCount } = await client.query('SELECT 1 FROM destination_categories WHERE lower(name) = lower($1) AND ($2::uuid IS NULL OR id <> $2)', [name, exceptId ?? null]);
  if (rowCount) throw AppError.conflict(`A category called "${name}" already exists.`);
}

export async function createCategory(ctx: AuditContext, input: CategoryInput) {
  return withTransaction(async (client) => {
    await assertUniqueCategoryName(client, input.name);
    const slug = await uniqueSlug(client, 'destination_categories', input.slug ?? slugify(input.name));
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO destination_categories (name, slug, description, icon, sort_order) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [input.name, slug, input.description ?? null, input.icon ?? null, input.sortOrder],
    );
    await logAdminAction(ctx, 'category.create', 'category', rows[0].id, { name: input.name }, client);
    return (await client.query(`SELECT ${CATEGORY_COLUMNS} FROM destination_categories c WHERE c.id = $1`, [rows[0].id])).rows[0];
  });
}

export async function updateCategory(ctx: AuditContext, id: string, input: CategoryInput) {
  return withTransaction(async (client) => {
    const current = await client.query<{ slug: string }>('SELECT slug FROM destination_categories WHERE id = $1 FOR UPDATE', [id]);
    if (!current.rows[0]) throw AppError.notFound('Category not found');
    await assertUniqueCategoryName(client, input.name, id);
    const slug = input.slug ? await uniqueSlug(client, 'destination_categories', input.slug, id) : current.rows[0].slug;
    await client.query(`UPDATE destination_categories SET name=$2, slug=$3, description=$4, icon=$5, sort_order=$6 WHERE id = $1`, [
      id, input.name, slug, input.description ?? null, input.icon ?? null, input.sortOrder,
    ]);
    await logAdminAction(ctx, 'category.update', 'category', id, { name: input.name }, client);
    return (await client.query(`SELECT ${CATEGORY_COLUMNS} FROM destination_categories c WHERE c.id = $1`, [id])).rows[0];
  });
}

/** Removing a category only unlinks it from destinations; the destinations stay. */
export async function deleteCategory(ctx: AuditContext, id: string) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ name: string }>('DELETE FROM destination_categories WHERE id = $1 RETURNING name', [id]);
    if (!rows[0]) throw AppError.notFound('Category not found');
    await logAdminAction(ctx, 'category.delete', 'category', id, { name: rows[0].name }, client);
  });
}

// ---------------------------------------------------------------- recommendations

const RECOMMENDATION_COLUMNS = `r.id, r.destination_id AS "destinationId", d.name AS "destinationName", r.title, r.reason,
  r.personality, r.interest, r.priority, r.is_active AS "isActive", r.created_at AS "createdAt", r.updated_at AS "updatedAt"`;

export async function listRecommendations() {
  const { rows } = await db().query(
    `SELECT ${RECOMMENDATION_COLUMNS} FROM recommendations r JOIN destinations d ON d.id = r.destination_id
      ORDER BY r.is_active DESC, r.priority DESC, r.created_at DESC`,
  );
  return rows;
}

async function assertDestinationExists(client: Pick<PoolClient, 'query'>, id: string) {
  const { rowCount } = await client.query('SELECT 1 FROM destinations WHERE id = $1', [id]);
  if (!rowCount) throw AppError.validation('Unknown destination', { destinationId: ['Choose an existing destination'] });
}

const getRecommendation = async (client: Pick<PoolClient, 'query'>, id: string) =>
  (await client.query(`SELECT ${RECOMMENDATION_COLUMNS} FROM recommendations r JOIN destinations d ON d.id = r.destination_id WHERE r.id = $1`, [id])).rows[0];

export async function createRecommendation(ctx: AuditContext, input: RecommendationInput) {
  return withTransaction(async (client) => {
    await assertDestinationExists(client, input.destinationId);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO recommendations (destination_id, title, reason, personality, interest, priority, is_active, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [input.destinationId, input.title, input.reason ?? null, input.personality ?? null, input.interest ?? null, input.priority, input.isActive, ctx.adminId],
    );
    await logAdminAction(ctx, 'recommendation.create', 'recommendation', rows[0].id, { title: input.title }, client);
    return getRecommendation(client, rows[0].id);
  });
}

export async function updateRecommendation(ctx: AuditContext, id: string, input: RecommendationInput) {
  return withTransaction(async (client) => {
    await assertDestinationExists(client, input.destinationId);
    const { rowCount } = await client.query(
      `UPDATE recommendations SET destination_id=$2, title=$3, reason=$4, personality=$5, interest=$6, priority=$7, is_active=$8 WHERE id = $1`,
      [id, input.destinationId, input.title, input.reason ?? null, input.personality ?? null, input.interest ?? null, input.priority, input.isActive],
    );
    if (!rowCount) throw AppError.notFound('Recommendation not found');
    await logAdminAction(ctx, 'recommendation.update', 'recommendation', id, { title: input.title, isActive: input.isActive }, client);
    return getRecommendation(client, id);
  });
}

export async function deleteRecommendation(ctx: AuditContext, id: string) {
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ title: string }>('DELETE FROM recommendations WHERE id = $1 RETURNING title', [id]);
    if (!rows[0]) throw AppError.notFound('Recommendation not found');
    await logAdminAction(ctx, 'recommendation.delete', 'recommendation', id, { title: rows[0].title }, client);
  });
}
