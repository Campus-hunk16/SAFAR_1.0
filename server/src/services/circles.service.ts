import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { AUTHOR_COLUMNS, escapeLike, notBlocked, pageMeta, toAuthor, type AuthorRow } from './social.shared.js';
import type { CircleInput, CircleUpdate, circleQuerySchema } from '../validators/social.validators.js';

type Q = Pick<PoolClient, 'query'>;

/*
 * Travel circles: small, temporary, date-bound groups for a shared activity in
 * a public place. Safety defaults:
 *  - the meeting point and the member list are shown to members only;
 *  - nobody shares contact details through SAFAR (there is no field for them);
 *  - people who blocked each other can't see or join each other's circles;
 *  - the host can remove a member; anyone can report a circle.
 */

/** Past circles read as "completed" whatever their stored status. */
const STATUS = `CASE WHEN c.status IN ('open', 'closed') AND c.activity_date < CURRENT_DATE THEN 'completed' ELSE c.status END`;

const SELECT = (viewer: string) => `
  SELECT c.id, c.title, c.description, c.interest, c.city, c.activity_date AS "activityDate",
         c.meeting_point AS "meetingPoint", c.max_members AS "maxMembers", ${STATUS} AS status,
         c.created_at AS "createdAt",
         d.id AS "destinationId", d.name AS "destinationName", d.slug AS "destinationSlug",
         (SELECT count(*)::int FROM circle_members m WHERE m.circle_id = c.id) AS "memberCount",
         (SELECT m.role FROM circle_members m WHERE m.circle_id = c.id AND m.user_id = ${viewer}) AS "myRole",
         ${AUTHOR_COLUMNS}
    FROM travel_circles c
    JOIN users u ON u.id = c.creator_id
    LEFT JOIN user_profiles up ON up.user_id = c.creator_id
    LEFT JOIN destinations d ON d.id = c.destination_id AND d.is_published`;

const visible = (viewer: string) => `c.status <> 'removed' AND u.status = 'active' AND ${notBlocked(viewer, 'c.creator_id')}`;

type CircleRow = AuthorRow &
  Record<string, unknown> & {
    destinationId: string | null;
    destinationName: string | null;
    destinationSlug: string | null;
    meetingPoint: string | null;
    memberCount: number;
    maxMembers: number;
    myRole: 'host' | 'member' | null;
    status: string;
  };

function toCircle(row: CircleRow, viewerId: string) {
  const { author_id, author_name, author_avatar, destinationId, destinationName, destinationSlug, meetingPoint, myRole, ...rest } = row;
  const isMember = myRole !== null;
  return {
    ...rest,
    destination: destinationId ? { id: destinationId, name: destinationName, slug: destinationSlug } : null,
    host: toAuthor({ author_id, author_name, author_avatar }, viewerId),
    myRole,
    isMember,
    spotsLeft: Math.max(0, row.maxMembers - row.memberCount),
    // Only people in the circle learn where it meets.
    meetingPoint: isMember ? meetingPoint : null,
    meetingPointHidden: !isMember && meetingPoint !== null,
  };
}

async function assertDestination(client: Q, id: string | null | undefined) {
  if (!id) return;
  const { rowCount } = await client.query('SELECT 1 FROM destinations WHERE id = $1 AND is_published', [id]);
  if (!rowCount) throw AppError.validation('Unknown destination', { destinationId: ['Choose a destination from the list'] });
}

/** Circles are for the near future: today up to one year ahead (checked against the database's date). */
async function assertActivityDate(client: Q, date: string) {
  const { rows } = await client.query<{ ok: boolean }>(
    `SELECT $1::date >= CURRENT_DATE AND $1::date <= CURRENT_DATE + INTERVAL '1 year' AS ok`,
    [date],
  );
  if (!rows[0].ok) throw AppError.validation('Invalid date', { activityDate: ['Pick a date between today and one year from now'] });
}

export async function listCircles(viewerId: string, query: z.infer<typeof circleQuerySchema>) {
  const params: unknown[] = [viewerId];
  const where = [visible('$1'), `c.status IN ('open', 'closed')`];
  if (query.from) {
    params.push(query.from);
    where.push(`c.activity_date >= GREATEST($${params.length}::date, CURRENT_DATE)`);
  } else {
    where.push('c.activity_date >= CURRENT_DATE');
  }
  if (query.q) {
    params.push(escapeLike(query.q));
    where.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length} OR c.city ILIKE $${params.length})`);
  }
  if (query.city) {
    params.push(query.city.toLowerCase());
    where.push(`lower(c.city) = $${params.length}`);
  }
  if (query.interest) {
    params.push(query.interest);
    where.push(`c.interest = $${params.length}`);
  }
  if (query.destinationId) {
    params.push(query.destinationId);
    where.push(`c.destination_id = $${params.length}`);
  }
  const whereSql = where.join(' AND ');
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query<CircleRow>(`${SELECT('$1')} WHERE ${whereSql} ORDER BY c.activity_date, c.created_at LIMIT $${params.length - 1} OFFSET $${params.length}`, params),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM travel_circles c JOIN users u ON u.id = c.creator_id WHERE ${whereSql}`, countParams),
  ]);
  return { items: rows.rows.map((r) => toCircle(r, viewerId)), meta: pageMeta(query.page, query.limit, count.rows[0].total) };
}

/** Circles you host or joined: upcoming first, then past and cancelled. */
export async function listMyCircles(userId: string) {
  const { rows } = await db().query<CircleRow>(
    `${SELECT('$1')} WHERE c.status <> 'removed' AND EXISTS (SELECT 1 FROM circle_members m WHERE m.circle_id = c.id AND m.user_id = $1)
      ORDER BY (c.activity_date >= CURRENT_DATE AND c.status IN ('open', 'closed')) DESC,
               CASE WHEN c.activity_date >= CURRENT_DATE THEN c.activity_date END ASC,
               c.activity_date DESC`,
    [userId],
  );
  return rows.map((r) => toCircle(r, userId));
}

export async function getCircle(viewerId: string, circleId: string, client: Q = db()) {
  const { rows } = await client.query<CircleRow>(`${SELECT('$1')} WHERE c.id = $2 AND ${visible('$1')}`, [viewerId, circleId]);
  if (!rows[0]) throw AppError.notFound('Circle not found');
  const circle = toCircle(rows[0], viewerId);
  let members: (ReturnType<typeof toAuthor> & { role: string })[] | null = null;
  if (circle.isMember) {
    const m = await client.query<AuthorRow & { role: string }>(
      `SELECT ${AUTHOR_COLUMNS}, m.role
         FROM circle_members m JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
        WHERE m.circle_id = $2 AND u.status = 'active' AND ${notBlocked('$1', 'm.user_id')}
        ORDER BY (m.role = 'host') DESC, m.joined_at`,
      [viewerId, circleId],
    );
    members = m.rows.map(({ role, ...r }) => ({ ...toAuthor(r, viewerId), role }));
  }
  return { ...circle, members };
}

export async function createCircle(userId: string, input: CircleInput) {
  return withTransaction(async (client) => {
    await assertDestination(client, input.destinationId);
    await assertActivityDate(client, input.activityDate);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO travel_circles (creator_id, title, description, interest, destination_id, city, activity_date, meeting_point, max_members)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [userId, input.title, input.description, input.interest, input.destinationId ?? null, input.city, input.activityDate, input.meetingPoint ?? null, input.maxMembers],
    );
    await client.query(`INSERT INTO circle_members (circle_id, user_id, role) VALUES ($1, $2, 'host')`, [rows[0].id, userId]);
    return getCircle(userId, rows[0].id, client);
  });
}

/** Locks the circle row and checks the caller hosts it. */
async function lockOwnCircle(client: Q, userId: string, circleId: string) {
  const { rows } = await client.query<{ creator_id: string; status: string; past: boolean; max_members: number }>(
    `SELECT creator_id, status, activity_date < CURRENT_DATE AS past, max_members FROM travel_circles WHERE id = $1 FOR UPDATE`,
    [circleId],
  );
  const c = rows[0];
  if (!c || c.status === 'removed') throw AppError.notFound('Circle not found');
  if (c.creator_id !== userId) throw AppError.forbidden('Only the host can change this circle');
  return c;
}

export async function updateCircle(userId: string, circleId: string, input: CircleUpdate) {
  return withTransaction(async (client) => {
    const c = await lockOwnCircle(client, userId, circleId);
    if (c.status === 'cancelled' || c.past) throw AppError.conflict('This circle has ended and can no longer be edited.');
    if (input.destinationId !== undefined) await assertDestination(client, input.destinationId);
    if (input.activityDate !== undefined) await assertActivityDate(client, input.activityDate);
    if (input.maxMembers !== undefined) {
      const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM circle_members WHERE circle_id = $1', [circleId]);
      if (input.maxMembers < rows[0].n) {
        throw AppError.validation('Too small', { maxMembers: [`${rows[0].n} people have already joined`] });
      }
    }
    const cols: Record<string, string> = {
      title: 'title', description: 'description', interest: 'interest', city: 'city', destinationId: 'destination_id',
      activityDate: 'activity_date', meetingPoint: 'meeting_point', maxMembers: 'max_members',
    };
    const sets: string[] = [];
    const values: unknown[] = [circleId];
    for (const [key, col] of Object.entries(cols)) {
      const v = (input as Record<string, unknown>)[key];
      if (v !== undefined) {
        values.push(v);
        sets.push(`${col} = $${values.length}`);
      }
    }
    await client.query(`UPDATE travel_circles SET ${sets.join(', ')} WHERE id = $1`, values);
    return getCircle(userId, circleId, client);
  });
}

export async function setCircleStatus(userId: string, circleId: string, status: 'open' | 'closed' | 'cancelled') {
  return withTransaction(async (client) => {
    const c = await lockOwnCircle(client, userId, circleId);
    if (c.status === 'cancelled') throw AppError.conflict('This circle was cancelled.');
    if (c.past) throw AppError.conflict('This circle has already happened.');
    await client.query('UPDATE travel_circles SET status = $2 WHERE id = $1', [circleId, status]);
    return getCircle(userId, circleId, client);
  });
}

export async function joinCircle(userId: string, circleId: string) {
  return withTransaction(async (client) => {
    // Row lock so two people can't both take the last spot.
    const { rows } = await client.query<{ status: string; past: boolean; max_members: number; creator_id: string; creator_active: boolean }>(
      `SELECT c.status, c.activity_date < CURRENT_DATE AS past, c.max_members, c.creator_id, u.status = 'active' AS creator_active
         FROM travel_circles c JOIN users u ON u.id = c.creator_id WHERE c.id = $1 FOR UPDATE OF c`,
      [circleId],
    );
    const c = rows[0];
    const blocked = c
      ? (await client.query(`SELECT 1 WHERE NOT (${notBlocked('$1', '$2::uuid')})`, [userId, c.creator_id])).rowCount
      : 0;
    if (!c || c.status === 'removed' || !c.creator_active || blocked) throw AppError.notFound('Circle not found');
    const already = await client.query('SELECT 1 FROM circle_members WHERE circle_id = $1 AND user_id = $2', [circleId, userId]);
    if (already.rowCount) return getCircle(userId, circleId, client);
    if (c.past) throw AppError.conflict('This circle has already happened.');
    if (c.status !== 'open') throw AppError.conflict(c.status === 'cancelled' ? 'This circle was cancelled.' : 'The host has closed this circle to new members.');
    const { rows: count } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM circle_members WHERE circle_id = $1', [circleId]);
    if (count[0].n >= c.max_members) throw AppError.conflict('This circle is full.');
    await client.query(`INSERT INTO circle_members (circle_id, user_id, role) VALUES ($1, $2, 'member')`, [circleId, userId]);
    return getCircle(userId, circleId, client);
  });
}

export async function leaveCircle(userId: string, circleId: string) {
  const { rows } = await db().query<{ role: string }>('SELECT role FROM circle_members WHERE circle_id = $1 AND user_id = $2', [circleId, userId]);
  if (!rows[0]) throw AppError.notFound("You're not in this circle");
  if (rows[0].role === 'host') throw AppError.badRequest('Hosts can cancel the circle instead of leaving it.');
  await db().query('DELETE FROM circle_members WHERE circle_id = $1 AND user_id = $2', [circleId, userId]);
  return { left: true };
}

export async function removeMember(hostId: string, circleId: string, memberId: string) {
  return withTransaction(async (client) => {
    await lockOwnCircle(client, hostId, circleId);
    if (memberId === hostId) throw AppError.badRequest("You can't remove yourself — cancel the circle instead.");
    const { rowCount } = await client.query(`DELETE FROM circle_members WHERE circle_id = $1 AND user_id = $2 AND role = 'member'`, [circleId, memberId]);
    if (!rowCount) throw AppError.notFound('Member not found');
    return getCircle(hostId, circleId, client);
  });
}
