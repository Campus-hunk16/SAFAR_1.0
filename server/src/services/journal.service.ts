import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import type { JournalCreate, JournalUpdate, journalQuerySchema } from '../validators/social.validators.js';

/**
 * Travel journal — always private. Every query is scoped by user_id, so
 * another traveller's entry is indistinguishable from a missing one (404).
 */
const COLUMNS = `j.id, j.title, j.content, j.entry_date AS "entryDate", j.mood,
  j.trip_id AS "tripId", t.title AS "tripTitle", COALESCE(j.destination_name, t.destination_name) AS "destinationName",
  j.created_at AS "createdAt", j.updated_at AS "updatedAt",
  COALESCE((SELECT array_agg(i.url ORDER BY i.sort_order) FROM journal_images i WHERE i.entry_id = j.id), '{}') AS images`;

type Q = Pick<PoolClient, 'query'>;

async function tripInfo(client: Q, userId: string, tripId: string) {
  const { rows } = await client.query<{ destination_id: string | null; destination_name: string }>(
    'SELECT destination_id, destination_name FROM trips WHERE id = $1 AND user_id = $2',
    [tripId, userId],
  );
  // Only your own trips can be linked; someone else's trip id behaves like a typo.
  if (!rows[0]) throw AppError.validation('Unknown trip', { tripId: ['Choose one of your trips'] });
  return rows[0];
}

async function replaceImages(client: Q, entryId: string, images: string[]) {
  await client.query('DELETE FROM journal_images WHERE entry_id = $1', [entryId]);
  if (images.length) {
    await client.query(
      `INSERT INTO journal_images (entry_id, url, sort_order)
       SELECT $1, url, ord - 1 FROM unnest($2::varchar[]) WITH ORDINALITY AS x(url, ord)`,
      [entryId, images],
    );
  }
}

export async function getEntry(userId: string, id: string, client: Q = db()) {
  const { rows } = await client.query(
    `SELECT ${COLUMNS} FROM journal_entries j LEFT JOIN trips t ON t.id = j.trip_id WHERE j.id = $1 AND j.user_id = $2`,
    [id, userId],
  );
  if (!rows[0]) throw AppError.notFound('Journal entry not found');
  return rows[0];
}

export async function listEntries(userId: string, query: z.infer<typeof journalQuerySchema>) {
  const params: unknown[] = [userId];
  const where = ['j.user_id = $1'];
  if (query.q) {
    params.push(`%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(j.title ILIKE $${params.length} OR j.content ILIKE $${params.length} OR COALESCE(j.destination_name, t.destination_name, '') ILIKE $${params.length})`);
  }
  if (query.tripId) {
    params.push(query.tripId);
    where.push(`j.trip_id = $${params.length}`);
  }
  if (query.mood) {
    params.push(query.mood);
    where.push(`j.mood = $${params.length}`);
  }
  const whereSql = where.join(' AND ');
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT ${COLUMNS} FROM journal_entries j LEFT JOIN trips t ON t.id = j.trip_id
        WHERE ${whereSql} ORDER BY j.entry_date DESC, j.created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(
      `SELECT count(*)::int AS total FROM journal_entries j LEFT JOIN trips t ON t.id = j.trip_id WHERE ${whereSql}`,
      countParams,
    ),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

export async function createEntry(userId: string, input: JournalCreate) {
  return withTransaction(async (client) => {
    const trip = input.tripId ? await tripInfo(client, userId, input.tripId) : null;
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (user_id, trip_id, destination_id, destination_name, title, content, entry_date, mood)
       VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::date, CURRENT_DATE), $8) RETURNING id`,
      [
        userId,
        input.tripId ?? null,
        trip?.destination_id ?? null,
        input.destinationName ?? null,
        input.title,
        input.content,
        input.entryDate ?? null,
        input.mood ?? null,
      ],
    );
    await replaceImages(client, rows[0].id, input.images);
    return getEntry(userId, rows[0].id, client);
  });
}

export async function updateEntry(userId: string, id: string, input: JournalUpdate) {
  return withTransaction(async (client) => {
    await getEntry(userId, id, client);
    const sets: string[] = [];
    const values: unknown[] = [id, userId];
    const set = (col: string, v: unknown) => {
      values.push(v);
      sets.push(`${col} = $${values.length}`);
    };
    if (input.title !== undefined) set('title', input.title);
    if (input.content !== undefined) set('content', input.content);
    if (input.entryDate !== undefined) set('entry_date', input.entryDate);
    if (input.mood !== undefined) set('mood', input.mood);
    if (input.destinationName !== undefined) set('destination_name', input.destinationName);
    if (input.tripId !== undefined) {
      const trip = input.tripId ? await tripInfo(client, userId, input.tripId) : null;
      set('trip_id', input.tripId);
      set('destination_id', trip?.destination_id ?? null);
    }
    if (sets.length) await client.query(`UPDATE journal_entries SET ${sets.join(', ')} WHERE id = $1 AND user_id = $2`, values);
    if (input.images !== undefined) {
      await replaceImages(client, id, input.images);
      await client.query('UPDATE journal_entries SET updated_at = now() WHERE id = $1', [id]);
    }
    return getEntry(userId, id, client);
  });
}

export async function deleteEntry(userId: string, id: string) {
  const { rowCount } = await db().query('DELETE FROM journal_entries WHERE id = $1 AND user_id = $2', [id, userId]);
  if (!rowCount) throw AppError.notFound('Journal entry not found');
  return { deleted: true };
}
