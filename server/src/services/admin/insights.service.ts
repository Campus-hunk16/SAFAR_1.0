import { db } from '../../database/db.js';
import { env } from '../../config/env.js';
import type { z } from 'zod';
import type { activityQuerySchema } from '../../validators/admin.validators.js';

const ACTIVITY_COLUMNS = `l.id, l.action, l.entity_type AS "entityType", l.entity_id AS "entityId", l.details,
  l.ip_address AS "ipAddress", l.created_at AS "createdAt", u.full_name AS "adminName", u.email AS "adminEmail"`;

/** Headline numbers for the admin overview. All counts are live SQL aggregates. */
export async function getDashboard() {
  const q = db();
  const [counts, popular, activity, signups] = await Promise.all([
    q.query(`SELECT
        (SELECT count(*)::int FROM users) AS "totalUsers",
        (SELECT count(*)::int FROM users WHERE status = 'active') AS "activeUsers",
        (SELECT count(*)::int FROM users WHERE status = 'suspended') AS "suspendedUsers",
        (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS "newUsers7d",
        (SELECT count(*)::int FROM users WHERE last_login_at > now() - interval '7 days') AS "activeUsers7d",
        (SELECT count(*)::int FROM trips) AS "totalTrips",
        (SELECT count(*)::int FROM trips WHERE created_at > now() - interval '7 days') AS "newTrips7d",
        (SELECT count(*)::int FROM itineraries) AS "itineraries",
        (SELECT count(*)::int FROM destinations) AS "totalDestinations",
        (SELECT count(*)::int FROM destinations WHERE is_published) AS "publishedDestinations",
        (SELECT count(*)::int FROM feedback) AS "totalFeedback",
        (SELECT count(*)::int FROM feedback WHERE status = 'new') AS "newFeedback",
        (SELECT round(avg(rating)::numeric, 1)::text FROM feedback WHERE rating IS NOT NULL) AS "averageRating",
        (SELECT count(*)::int FROM chat_messages WHERE role = 'user' AND created_at > now() - interval '7 days') AS "shiviMessages7d"`),
    q.query(`SELECT d.id, d.name, d.slug,
               (SELECT count(*)::int FROM favorite_destinations f WHERE f.destination_id = d.id) AS favorites,
               (SELECT count(*)::int FROM trips t WHERE t.destination_id = d.id) AS trips
             FROM destinations d
            ORDER BY (SELECT count(*) FROM favorite_destinations f WHERE f.destination_id = d.id)
                   + (SELECT count(*) FROM trips t WHERE t.destination_id = d.id) DESC, d.name
            LIMIT 5`),
    q.query(`SELECT ${ACTIVITY_COLUMNS} FROM admin_activity_logs l LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.created_at DESC LIMIT 8`),
    q.query(`SELECT id, full_name AS "fullName", email, created_at AS "createdAt" FROM users ORDER BY created_at DESC LIMIT 5`),
  ]);
  return { stats: counts.rows[0], popularDestinations: popular.rows, recentActivity: activity.rows, recentSignups: signups.rows };
}

/** Time series and breakdowns for the analytics page (last 30 days, server's local dates). */
export async function getAnalytics() {
  const q = db();
  const series = (table: string, extra = '') =>
    q.query<{ date: string; count: number }>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS date,
              (SELECT count(*)::int FROM ${table} x WHERE x.created_at::date = day::date ${extra}) AS count
         FROM generate_series(CURRENT_DATE - 29, CURRENT_DATE, interval '1 day') AS day
        ORDER BY day`,
    );
  const [signups, trips, chats, personalities, budgets, topDestinations, feedbackByType, ratings] = await Promise.all([
    series('users'),
    series('trips'),
    series('chat_messages', "AND x.role = 'user'"),
    q.query(`SELECT COALESCE(p.travel_personality, 'not_set') AS key, count(*)::int AS count
               FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id GROUP BY 1 ORDER BY 2 DESC`),
    q.query(`SELECT CASE WHEN total_budget < 5000 THEN 'Under ₹5,000'
                         WHEN total_budget < 15000 THEN '₹5,000 – ₹15,000'
                         WHEN total_budget < 40000 THEN '₹15,000 – ₹40,000'
                         ELSE '₹40,000+' END AS key,
                    count(*)::int AS count,
                    min(total_budget) AS sort
               FROM trips GROUP BY 1 ORDER BY sort`),
    q.query(`SELECT COALESCE(d.name, t.destination_name) AS key, count(*)::int AS count
               FROM trips t LEFT JOIN destinations d ON d.id = t.destination_id
              GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`),
    q.query(`SELECT type AS key, count(*)::int AS count FROM feedback GROUP BY 1 ORDER BY 2 DESC`),
    q.query(`SELECT rating AS key, count(*)::int AS count FROM feedback WHERE rating IS NOT NULL GROUP BY 1 ORDER BY 1`),
  ]);
  return {
    signupsByDay: signups.rows,
    tripsByDay: trips.rows,
    shiviMessagesByDay: chats.rows,
    personalities: personalities.rows,
    tripBudgets: budgets.rows.map(({ key, count }) => ({ key, count })),
    topDestinations: topDestinations.rows,
    feedbackByType: feedbackByType.rows,
    ratings: ratings.rows,
  };
}

export async function listActivity(query: z.infer<typeof activityQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.action) {
    params.push(`${query.action.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`l.action LIKE $${params.length}`);
  }
  if (query.entityType) {
    params.push(query.entityType);
    where.push(`l.entity_type = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT ${ACTIVITY_COLUMNS} FROM admin_activity_logs l LEFT JOIN users u ON u.id = l.admin_id
       ${whereSql} ORDER BY l.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM admin_activity_logs l ${whereSql}`, countParams),
  ]);
  const total = count.rows[0].total;
  return { items: rows.rows, meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
}

/** Read-only system configuration for the admin settings page. Never includes secrets. */
export async function getSettings() {
  const [{ rows: dbRows }, { rows: migrations }] = await Promise.all([
    db().query<{ version: string }>(`SELECT current_setting('server_version') AS version`),
    db().query<{ filename: string; applied_at: string }>('SELECT filename, applied_at FROM schema_migrations ORDER BY filename'),
  ]);
  return {
    environment: env.NODE_ENV,
    database: { connected: true, postgresVersion: dbRows[0].version, migrations },
    ai: {
      configured: !!env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      fallbackModel: env.GEMINI_FALLBACK_MODEL,
    },
    limits: {
      apiRequestsPer15MinPerIp: 1000,
      credentialAttemptsPer15MinPerIp: 20,
      aiGenerationsPerHourPerUser: 15,
      shiviMessagesPer15MinPerUser: 40,
      feedbackPerHourPerUser: 10,
      communityPostsPerHourPerUser: 30,
    },
    security: {
      accessTokenMinutes: 15,
      refreshTokenDays: 7,
      corsOrigin: env.CLIENT_URL,
      passwordReset: 'Links are printed in the API console in development (no email service configured).',
    },
  };
}
