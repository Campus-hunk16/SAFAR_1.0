import type { Role } from '../utils/tokens.js';

/**
 * Built-in avatars (no uploads). Stored in user_profiles.avatar_url as
 * "avatar:<key>"; the client draws each one as an icon on a coloured badge.
 */
export const AVATARS = ['compass', 'mountain', 'waves', 'leaf', 'sun', 'camera', 'coffee', 'tent', 'plane', 'map'] as const;
export type AvatarKey = (typeof AVATARS)[number];

export const avatarToDb = (key: AvatarKey | null) => (key ? `avatar:${key}` : null);
export function avatarFromDb(value: string | null | undefined): AvatarKey | null {
  const key = value?.startsWith('avatar:') ? value.slice(7) : null;
  return key && (AVATARS as readonly string[]).includes(key) ? (key as AvatarKey) : null;
}

/** Raw users row (never send this to a client — it contains password_hash). */
export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  status: 'active' | 'suspended';
  onboarding_completed: boolean;
  last_login_at: Date | null;
  created_at: Date;
  /** Optional join from user_profiles. */
  avatar_url?: string | null;
}

/** Public user shape. The ONLY way user data leaves the API. */
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: 'active' | 'suspended';
  onboardingCompleted: boolean;
  avatar: AvatarKey | null;
  createdAt: string;
}

export function toPublicUser(row: Omit<UserRow, 'password_hash'> | UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    onboardingCompleted: row.onboarding_completed,
    avatar: avatarFromDb(row.avatar_url),
    createdAt: new Date(row.created_at).toISOString(),
  };
}
