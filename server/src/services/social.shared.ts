import { avatarFromDb } from './user.mapper.js';

/**
 * How other travellers see a person in community spaces: first name plus last
 * initial and a built-in avatar. Never the email, full surname or anything
 * that would help someone track a solo traveller down.
 */
export function publicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? 'Traveller';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export interface AuthorRow {
  author_id: string;
  author_name: string;
  author_avatar: string | null;
}

export function toAuthor(row: AuthorRow, viewerId: string) {
  return { id: row.author_id, name: publicName(row.author_name), avatar: avatarFromDb(row.author_avatar), isMe: row.author_id === viewerId };
}

/** SQL columns for the author of `alias`.user_id (expects `users u` and `user_profiles up` joins). */
export const AUTHOR_COLUMNS = `u.id AS author_id, u.full_name AS author_name, up.avatar_url AS author_avatar`;

/**
 * True when neither person has blocked the other. `$viewer` is the viewer's
 * parameter placeholder and `col` the other person's id column.
 */
export const notBlocked = (viewer: string, col: string) =>
  `NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = ${viewer} AND b.blocked_id = ${col}) OR (b.blocker_id = ${col} AND b.blocked_id = ${viewer}))`;

export const escapeLike = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const pageMeta = (page: number, limit: number, total: number) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });
