import { db, withTransaction } from '../../database/db.js';
import { AppError } from '../../utils/AppError.js';
import { avatarFromDb } from '../user.mapper.js';
import { TRIP_STATUS } from '../trip.sql.js';
import { logAdminAction, type AuditContext } from './audit.js';
import type { z } from 'zod';
import type { adminTripQuerySchema, adminUserQuerySchema } from '../../validators/admin.validators.js';

/** Columns safe to show admins — never password_hash or tokens. */
const USER_LIST_COLUMNS = `
  u.id, u.email, u.full_name AS "fullName", u.role, u.status, u.onboarding_completed AS "onboardingCompleted",
  u.created_at AS "createdAt", u.last_login_at AS "lastLoginAt", p.avatar_url AS "avatarRaw",
  (SELECT count(*)::int FROM trips t WHERE t.user_id = u.id) AS "tripCount"`;

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function shapeUser<T extends { avatarRaw?: string | null }>(row: T) {
  const { avatarRaw, ...rest } = row;
  return { ...rest, avatar: avatarFromDb(avatarRaw) };
}

export async function listUsers(query: z.infer<typeof adminUserQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.q) {
    params.push(like(query.q));
    where.push(`(u.email ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
  }
  if (query.role) {
    params.push(query.role);
    where.push(`u.role = $${params.length}`);
  }
  if (query.status) {
    params.push(query.status);
    where.push(`u.status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT ${USER_LIST_COLUMNS} FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       ${whereSql} ORDER BY u.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM users u ${whereSql}`, countParams),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows.map(shapeUser), meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

export async function getUser(userId: string) {
  const { rows } = await db().query(
    `SELECT ${USER_LIST_COLUMNS},
            p.home_city AS "homeCity", p.travel_personality AS "travelPersonality", p.dream_destination AS "dreamDestination",
            pr.interests, pr.preferred_budget AS "preferredBudget", pr.travel_pace AS "travelPace",
            (SELECT count(*)::int FROM favorite_destinations f WHERE f.user_id = u.id) AS "favoriteCount",
            (SELECT count(*)::int FROM chat_sessions c WHERE c.user_id = u.id) AS "chatCount",
            (SELECT count(*)::int FROM feedback f WHERE f.user_id = u.id) AS "feedbackCount",
            (SELECT count(*)::int FROM refresh_tokens r WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.expires_at > now()) AS "activeSessions"
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN preferences pr ON pr.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  if (!rows[0]) throw AppError.notFound('User not found');
  return shapeUser(rows[0]);
}

/** Suspend / reactivate. Admins can't change their own status; suspending signs the user out everywhere. */
export async function setUserStatus(ctx: AuditContext, userId: string, status: 'active' | 'suspended') {
  if (userId === ctx.adminId) throw AppError.forbidden("You can't change your own account status.");
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ status: string; email: string }>('SELECT status, email FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!rows[0]) throw AppError.notFound('User not found');
    if (rows[0].status === status) return;
    await client.query('UPDATE users SET status = $2 WHERE id = $1', [userId, status]);
    if (status === 'suspended') {
      await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    }
    await logAdminAction(ctx, status === 'suspended' ? 'user.suspend' : 'user.activate', 'user', userId, { email: rows[0].email, from: rows[0].status, to: status }, client);
  });
  return getUser(userId);
}

/**
 * Promote / demote. Admins can't change their own role (prevents accidental
 * self-lockout), and the last active admin can never be demoted.
 */
export async function setUserRole(ctx: AuditContext, userId: string, role: 'user' | 'admin') {
  if (userId === ctx.adminId) throw AppError.forbidden("You can't change your own role.");
  await withTransaction(async (client) => {
    // Lock all admin rows so two concurrent demotions can't remove the last admin.
    await client.query(`SELECT id FROM users WHERE role = 'admin' FOR UPDATE`);
    const { rows } = await client.query<{ role: string; email: string; status: string }>('SELECT role, email, status FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!rows[0]) throw AppError.notFound('User not found');
    if (rows[0].role === role) return;
    if (role === 'user') {
      const { rows: admins } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND status = 'active' AND id <> $1`, [userId]);
      if (admins[0].n < 1) throw AppError.conflict('SAFAR must always have at least one active admin.');
    }
    await client.query('UPDATE users SET role = $2 WHERE id = $1', [userId, role]);
    await logAdminAction(ctx, role === 'admin' ? 'user.promote' : 'user.demote', 'user', userId, { email: rows[0].email, from: rows[0].role, to: role }, client);
  });
  return getUser(userId);
}

export async function listAllTrips(query: z.infer<typeof adminTripQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.q) {
    params.push(like(query.q));
    where.push(`(t.destination_name ILIKE $${params.length} OR t.title ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
  }
  if (query.status) {
    params.push(query.status);
    where.push(`${TRIP_STATUS} = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT t.id, t.title, t.destination_name AS "destinationName", t.start_date AS "startDate", t.end_date AS "endDate",
              t.duration_days AS "durationDays", t.total_budget AS "totalBudget", ${TRIP_STATUS} AS status,
              t.created_at AS "createdAt", u.id AS "userId", u.full_name AS "userName", u.email AS "userEmail",
              EXISTS (SELECT 1 FROM itineraries i WHERE i.trip_id = t.id) AS "hasItinerary",
              (SELECT count(*)::int FROM expenses e WHERE e.trip_id = t.id) AS "expenseCount"
         FROM trips t JOIN users u ON u.id = t.user_id
         ${whereSql}
        ORDER BY t.created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM trips t JOIN users u ON u.id = t.user_id ${whereSql}`, countParams),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}
