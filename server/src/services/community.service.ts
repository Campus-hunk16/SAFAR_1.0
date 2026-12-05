import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { AUTHOR_COLUMNS, escapeLike, notBlocked, pageMeta, toAuthor, type AuthorRow } from './social.shared.js';
import type { PostInput, PostUpdate, postQuerySchema, reportSchema } from '../validators/social.validators.js';

type Q = Pick<PoolClient, 'query'>;

/*
 * Visibility rules (applied in every query):
 *  - others see only `published` posts/comments by active accounts;
 *  - authors also see their own `hidden` items (with the status) so they know a moderator stepped in;
 *  - `removed` is visible to moderators only;
 *  - if either person has blocked the other, neither sees the other's posts or comments.
 */
const visiblePost = (viewer: string) =>
  `(p.status = 'published' OR (p.status = 'hidden' AND p.user_id = ${viewer})) AND u.status = 'active' AND ${notBlocked(viewer, 'p.user_id')}`;

const POST_SELECT = (viewer: string) => `
  SELECT p.id, p.title, p.content, p.tags, p.status, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
         d.id AS "destinationId", d.name AS "destinationName", d.slug AS "destinationSlug",
         (SELECT count(*)::int FROM community_post_likes l WHERE l.post_id = p.id) AS "likeCount",
         (SELECT count(*)::int FROM community_comments c JOIN users cu ON cu.id = c.user_id
           WHERE c.post_id = p.id AND c.status = 'published' AND cu.status = 'active' AND ${notBlocked(viewer, 'c.user_id')}) AS "commentCount",
         EXISTS (SELECT 1 FROM community_post_likes l WHERE l.post_id = p.id AND l.user_id = ${viewer}) AS "likedByMe",
         ${AUTHOR_COLUMNS}
    FROM community_posts p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN user_profiles up ON up.user_id = p.user_id
    LEFT JOIN destinations d ON d.id = p.destination_id AND d.is_published`;

type PostRow = AuthorRow & Record<string, unknown> & { destinationId: string | null; destinationName: string | null; destinationSlug: string | null };

function toPost(row: PostRow, viewerId: string) {
  const { author_id, author_name, author_avatar, destinationId, destinationName, destinationSlug, ...rest } = row;
  return {
    ...rest,
    destination: destinationId ? { id: destinationId, name: destinationName, slug: destinationSlug } : null,
    author: toAuthor({ author_id, author_name, author_avatar }, viewerId),
  };
}

async function assertDestination(client: Q, id: string | null | undefined) {
  if (!id) return;
  const { rowCount } = await client.query('SELECT 1 FROM destinations WHERE id = $1 AND is_published', [id]);
  if (!rowCount) throw AppError.validation('Unknown destination', { destinationId: ['Choose a destination from the list'] });
}

// ---------------------------------------------------------------- posts
export async function listPosts(viewerId: string, query: z.infer<typeof postQuerySchema>) {
  const params: unknown[] = [viewerId];
  const where = [visiblePost('$1')];
  if (query.q) {
    params.push(escapeLike(query.q));
    where.push(`(p.title ILIKE $${params.length} OR p.content ILIKE $${params.length})`);
  }
  if (query.tag) {
    params.push(query.tag);
    where.push(`$${params.length} = ANY(p.tags)`);
  }
  if (query.destinationId) {
    params.push(query.destinationId);
    where.push(`p.destination_id = $${params.length}`);
  }
  if (query.mine) where.push('p.user_id = $1');
  const whereSql = where.join(' AND ');
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count] = await Promise.all([
    db().query<PostRow>(`${POST_SELECT('$1')} WHERE ${whereSql} ORDER BY p.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM community_posts p JOIN users u ON u.id = p.user_id WHERE ${whereSql}`, countParams),
  ]);
  return { items: rows.rows.map((r) => toPost(r, viewerId)), meta: pageMeta(query.page, query.limit, count.rows[0].total) };
}

export async function getPost(viewerId: string, postId: string, client: Q = db()) {
  const { rows } = await client.query<PostRow>(`${POST_SELECT('$1')} WHERE p.id = $2 AND ${visiblePost('$1')}`, [viewerId, postId]);
  if (!rows[0]) throw AppError.notFound('Post not found');
  const comments = await client.query<AuthorRow & Record<string, unknown>>(
    `SELECT c.id, c.content, c.status, c.created_at AS "createdAt", c.updated_at AS "updatedAt", ${AUTHOR_COLUMNS}
       FROM community_comments c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN user_profiles up ON up.user_id = c.user_id
      WHERE c.post_id = $2 AND u.status = 'active' AND ${notBlocked('$1', 'c.user_id')}
        AND (c.status = 'published' OR (c.status = 'hidden' AND c.user_id = $1))
      ORDER BY c.created_at`,
    [viewerId, postId],
  );
  return {
    ...toPost(rows[0], viewerId),
    comments: comments.rows.map(({ author_id, author_name, author_avatar, ...c }) => ({ ...c, author: toAuthor({ author_id, author_name, author_avatar }, viewerId) })),
  };
}

export async function createPost(userId: string, input: PostInput) {
  return withTransaction(async (client) => {
    await assertDestination(client, input.destinationId);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO community_posts (user_id, destination_id, title, content, tags) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, input.destinationId ?? null, input.title, input.content, input.tags],
    );
    return getPost(userId, rows[0].id, client);
  });
}

/** Only the author may edit; a moderator-hidden post can't be edited back into view. */
async function assertOwnPost(client: Q, userId: string, postId: string) {
  const { rows } = await client.query<{ user_id: string; status: string }>('SELECT user_id, status FROM community_posts WHERE id = $1', [postId]);
  if (!rows[0] || rows[0].status === 'removed' || rows[0].user_id !== userId) throw AppError.notFound('Post not found');
  return rows[0];
}

export async function updatePost(userId: string, postId: string, input: PostUpdate) {
  return withTransaction(async (client) => {
    await assertOwnPost(client, userId, postId);
    if (input.destinationId !== undefined) await assertDestination(client, input.destinationId);
    const sets: string[] = [];
    const values: unknown[] = [postId];
    const set = (col: string, v: unknown) => {
      values.push(v);
      sets.push(`${col} = $${values.length}`);
    };
    if (input.title !== undefined) set('title', input.title);
    if (input.content !== undefined) set('content', input.content);
    if (input.tags !== undefined) set('tags', input.tags);
    if (input.destinationId !== undefined) set('destination_id', input.destinationId);
    await client.query(`UPDATE community_posts SET ${sets.join(', ')} WHERE id = $1`, values);
    return getPost(userId, postId, client);
  });
}

export async function deletePost(userId: string, postId: string) {
  return withTransaction(async (client) => {
    await assertOwnPost(client, userId, postId);
    await client.query('DELETE FROM community_posts WHERE id = $1', [postId]);
    return { deleted: true };
  });
}

// ---------------------------------------------------------------- likes
async function assertVisiblePost(client: Q, viewerId: string, postId: string) {
  const { rowCount } = await client.query(
    `SELECT 1 FROM community_posts p JOIN users u ON u.id = p.user_id WHERE p.id = $2 AND p.status = 'published' AND ${visiblePost('$1')}`,
    [viewerId, postId],
  );
  if (!rowCount) throw AppError.notFound('Post not found');
}

export async function setLike(userId: string, postId: string, liked: boolean) {
  await assertVisiblePost(db(), userId, postId);
  if (liked) await db().query('INSERT INTO community_post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [postId, userId]);
  else await db().query('DELETE FROM community_post_likes WHERE post_id = $1 AND user_id = $2', [postId, userId]);
  const { rows } = await db().query<{ n: number }>('SELECT count(*)::int AS n FROM community_post_likes WHERE post_id = $1', [postId]);
  return { liked, likeCount: rows[0].n };
}

// ---------------------------------------------------------------- comments
export async function addComment(userId: string, postId: string, content: string) {
  return withTransaction(async (client) => {
    await assertVisiblePost(client, userId, postId);
    await client.query('INSERT INTO community_comments (post_id, user_id, content) VALUES ($1, $2, $3)', [postId, userId, content]);
    return getPost(userId, postId, client);
  });
}

async function ownComment(client: Q, userId: string, commentId: string) {
  const { rows } = await client.query<{ post_id: string }>(
    `SELECT post_id FROM community_comments WHERE id = $1 AND user_id = $2 AND status <> 'removed'`,
    [commentId, userId],
  );
  if (!rows[0]) throw AppError.notFound('Comment not found');
  return rows[0].post_id;
}

export async function updateComment(userId: string, commentId: string, content: string) {
  return withTransaction(async (client) => {
    const postId = await ownComment(client, userId, commentId);
    await client.query('UPDATE community_comments SET content = $2 WHERE id = $1', [commentId, content]);
    return getPost(userId, postId, client);
  });
}

export async function deleteComment(userId: string, commentId: string) {
  return withTransaction(async (client) => {
    await ownComment(client, userId, commentId);
    await client.query('DELETE FROM community_comments WHERE id = $1', [commentId]);
    return { deleted: true };
  });
}

// ---------------------------------------------------------------- reports
const REPORT_TARGET_SQL: Record<string, string> = {
  post: `SELECT user_id AS owner FROM community_posts WHERE id = $1 AND status <> 'removed'`,
  comment: `SELECT user_id AS owner FROM community_comments WHERE id = $1 AND status <> 'removed'`,
  circle: `SELECT creator_id AS owner FROM travel_circles WHERE id = $1 AND status <> 'removed'`,
  user: `SELECT id AS owner FROM users WHERE id = $1`,
};

/** One report per person per item; reporting again just confirms it was received. */
export async function report(userId: string, input: z.infer<typeof reportSchema>) {
  const { rows } = await db().query<{ owner: string }>(REPORT_TARGET_SQL[input.contentType], [input.contentId]);
  if (!rows[0]) throw AppError.notFound('Nothing to report here');
  if (rows[0].owner === userId) throw AppError.badRequest("You can't report your own content");
  await db().query(
    `INSERT INTO content_reports (reporter_id, content_type, content_id, reason, details) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (reporter_id, content_type, content_id) DO NOTHING`,
    [userId, input.contentType, input.contentId, input.reason, input.details ?? null],
  );
  return { reported: true };
}

// ---------------------------------------------------------------- blocks
export async function listBlocks(userId: string) {
  const { rows } = await db().query<AuthorRow & { blockedAt: string }>(
    `SELECT ${AUTHOR_COLUMNS}, b.created_at AS "blockedAt"
       FROM user_blocks b JOIN users u ON u.id = b.blocked_id LEFT JOIN user_profiles up ON up.user_id = u.id
      WHERE b.blocker_id = $1 ORDER BY b.created_at DESC`,
    [userId],
  );
  return rows.map(({ blockedAt, ...r }) => ({ ...toAuthor(r, userId), blockedAt }));
}

/**
 * Blocking hides both people's posts, comments and circles from each other and
 * stops them joining each other's circles. The blocked person is not notified.
 */
export async function block(userId: string, targetId: string) {
  if (targetId === userId) throw AppError.badRequest("You can't block yourself");
  const { rowCount } = await db().query(`SELECT 1 FROM users WHERE id = $1 AND role = 'user'`, [targetId]);
  if (!rowCount) throw AppError.notFound('Traveller not found');
  return withTransaction(async (client) => {
    await client.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, targetId]);
    // Leave each other's circles (hosts stay; members on the other side are removed).
    await client.query(
      `DELETE FROM circle_members m USING travel_circles c
        WHERE m.circle_id = c.id AND m.role = 'member'
          AND ((m.user_id = $1 AND c.creator_id = $2) OR (m.user_id = $2 AND c.creator_id = $1))`,
      [userId, targetId],
    );
    return { blocked: true };
  });
}

export async function unblock(userId: string, targetId: string) {
  await db().query('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [userId, targetId]);
  return { blocked: false };
}
