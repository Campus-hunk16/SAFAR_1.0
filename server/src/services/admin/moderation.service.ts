import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { db, withTransaction } from '../../database/db.js';
import { AppError } from '../../utils/AppError.js';
import { escapeLike, pageMeta } from '../social.shared.js';
import { logAdminAction, type AuditContext } from './audit.js';
import type { adminContentQuerySchema, adminReportQuerySchema } from '../../validators/social.validators.js';

type Q = Pick<PoolClient, 'query'>;

/**
 * Report queue with a preview of what was reported. `content_id` is
 * polymorphic, so each type is joined separately.
 */
export async function listReports(query: z.infer<typeof adminReportQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.status) {
    params.push(query.status);
    where.push(`r.status = $${params.length}`);
  }
  if (query.contentType) {
    params.push(query.contentType);
    where.push(`r.content_type = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count, summary] = await Promise.all([
    db().query(
      `SELECT r.id, r.content_type AS "contentType", r.content_id AS "contentId", r.reason, r.details, r.status,
              r.created_at AS "createdAt", r.reviewed_at AS "reviewedAt",
              rep.full_name AS "reporterName", rep.email AS "reporterEmail",
              (SELECT count(*)::int FROM content_reports r2 WHERE r2.content_type = r.content_type AND r2.content_id = r.content_id) AS "reportCount",
              COALESCE(p.title, ci.title, tu.full_name, left(cm.content, 80)) AS "targetTitle",
              COALESCE(p.content, cm.content, ci.description, tu.email) AS "targetText",
              COALESCE(p.status, cm.status, ci.status, tu.status) AS "targetStatus",
              cm.post_id AS "commentPostId",
              ow.id AS "ownerId", ow.full_name AS "ownerName", ow.email AS "ownerEmail"
         FROM content_reports r
         JOIN users rep ON rep.id = r.reporter_id
         LEFT JOIN community_posts p ON r.content_type = 'post' AND p.id = r.content_id
         LEFT JOIN community_comments cm ON r.content_type = 'comment' AND cm.id = r.content_id
         LEFT JOIN travel_circles ci ON r.content_type = 'circle' AND ci.id = r.content_id
         LEFT JOIN users tu ON r.content_type = 'user' AND tu.id = r.content_id
         LEFT JOIN users ow ON ow.id = COALESCE(p.user_id, cm.user_id, ci.creator_id, tu.id)
         ${whereSql}
        ORDER BY (r.status = 'open') DESC, r.created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM content_reports r ${whereSql}`, countParams),
    db().query(`SELECT status, count(*)::int AS count FROM content_reports GROUP BY status`),
  ]);
  return {
    items: rows.rows,
    meta: { ...pageMeta(query.page, query.limit, count.rows[0].total), byStatus: Object.fromEntries(summary.rows.map((r) => [r.status, r.count])) },
  };
}

export async function resolveReport(ctx: AuditContext, id: string, status: 'reviewed' | 'actioned' | 'dismissed') {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE content_reports SET status = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1
       RETURNING id, content_type AS "contentType", content_id AS "contentId", status`,
      [id, status, ctx.adminId],
    );
    if (!rows[0]) throw AppError.notFound('Report not found');
    await logAdminAction(ctx, 'report.resolve', 'report', id, { status, contentType: rows[0].contentType }, client);
    return rows[0];
  });
}

/** Hiding/removing content also closes its open reports as "actioned". */
async function closeReports(client: Q, ctx: AuditContext, type: string, contentId: string) {
  await client.query(
    `UPDATE content_reports SET status = 'actioned', reviewed_by = $3, reviewed_at = now()
      WHERE content_type = $1 AND content_id = $2 AND status = 'open'`,
    [type, contentId, ctx.adminId],
  );
}

const TABLE = { post: 'community_posts', comment: 'community_comments' } as const;

export async function setContentStatus(ctx: AuditContext, type: 'post' | 'comment', id: string, status: 'published' | 'hidden' | 'removed') {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; status: string }>(
      `UPDATE ${TABLE[type]} SET status = $2 WHERE id = $1 RETURNING id, status`,
      [id, status],
    );
    if (!rows[0]) throw AppError.notFound(type === 'post' ? 'Post not found' : 'Comment not found');
    if (status !== 'published') await closeReports(client, ctx, type, id);
    await logAdminAction(ctx, `${type}.moderate`, type, id, { status }, client);
    return rows[0];
  });
}

export async function setCircleStatusAdmin(ctx: AuditContext, id: string, status: 'open' | 'closed' | 'cancelled' | 'removed') {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; status: string; title: string }>(
      `UPDATE travel_circles SET status = $2 WHERE id = $1 RETURNING id, status, title`,
      [id, status],
    );
    if (!rows[0]) throw AppError.notFound('Circle not found');
    if (status === 'removed' || status === 'cancelled') await closeReports(client, ctx, 'circle', id);
    await logAdminAction(ctx, 'circle.moderate', 'circle', id, { status, title: rows[0].title }, client);
    return rows[0];
  });
}

export async function listPostsAdmin(query: z.infer<typeof adminContentQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.status) {
    params.push(query.status);
    where.push(`p.status = $${params.length}`);
  }
  if (query.q) {
    params.push(escapeLike(query.q));
    where.push(`(p.title ILIKE $${params.length} OR p.content ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT p.id, p.title, left(p.content, 300) AS excerpt, p.tags, p.status, p.created_at AS "createdAt",
              u.full_name AS "authorName", u.email AS "authorEmail",
              (SELECT count(*)::int FROM community_comments c WHERE c.post_id = p.id) AS "commentCount",
              (SELECT count(*)::int FROM community_post_likes l WHERE l.post_id = p.id) AS "likeCount",
              (SELECT count(*)::int FROM content_reports r WHERE r.content_type = 'post' AND r.content_id = p.id AND r.status = 'open') AS "openReports"
         FROM community_posts p JOIN users u ON u.id = p.user_id
         ${whereSql} ORDER BY p.created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM community_posts p JOIN users u ON u.id = p.user_id ${whereSql}`, countParams),
  ]);
  return { items: rows.rows, meta: pageMeta(query.page, query.limit, count.rows[0].total) };
}

export async function listCirclesAdmin(query: z.infer<typeof adminContentQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.q) {
    params.push(escapeLike(query.q));
    where.push(`(c.title ILIKE $${params.length} OR c.city ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query(
      `SELECT c.id, c.title, c.city, c.interest, c.activity_date AS "activityDate", c.max_members AS "maxMembers",
              CASE WHEN c.status IN ('open', 'closed') AND c.activity_date < CURRENT_DATE THEN 'completed' ELSE c.status END AS status,
              c.created_at AS "createdAt", u.full_name AS "hostName", u.email AS "hostEmail",
              (SELECT count(*)::int FROM circle_members m WHERE m.circle_id = c.id) AS "memberCount",
              (SELECT count(*)::int FROM content_reports r WHERE r.content_type = 'circle' AND r.content_id = c.id AND r.status = 'open') AS "openReports"
         FROM travel_circles c JOIN users u ON u.id = c.creator_id
         ${whereSql} ORDER BY c.activity_date DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM travel_circles c JOIN users u ON u.id = c.creator_id ${whereSql}`, countParams),
  ]);
  return { items: rows.rows, meta: pageMeta(query.page, query.limit, count.rows[0].total) };
}
