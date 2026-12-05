import { z } from 'zod';

/** Password policy shared by registration, reset, change-password and the admin seed. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters') // bcrypt only uses the first 72 bytes
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a number');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(255));

export const TRAVEL_PERSONALITIES = [
  'peaceful_explorer',
  'social_traveler',
  'adventure_seeker',
  'luxury_flyer',
] as const;

export const BUDGET_LEVELS = ['budget', 'moderate', 'premium', 'luxury'] as const;

export const TRAVEL_PACES = ['slow', 'balanced', 'fast'] as const;

export const TRAVEL_MOODS = ['calm', 'adventurous', 'curious', 'social', 'reflective', 'indulgent'] as const;

/** Interest tags. Keep in sync with client/src/constants/travel.ts and destination seed tags. */
export const INTERESTS = [
  'photography',
  'cafes',
  'food',
  'street food',
  'history',
  'culture',
  'architecture',
  'nature',
  'trekking',
  'adventure',
  'beaches',
  'spirituality',
  'yoga',
  'wildlife',
  'shopping',
  'nightlife',
  'art',
  'cycling',
] as const;

export const TRAVEL_STYLES = [
  'peaceful',
  'adventure',
  'cultural',
  'social',
  'luxury',
  'backpacking',
  'spiritual',
  'nature',
  'city',
  'slow',
] as const;

export const ACCOMMODATION_TYPES = ['hostel', 'homestay', 'guesthouse', 'budget_hotel', 'boutique_hotel', 'luxury_hotel'] as const;

export const TRANSPORT_TYPES = ['train', 'bus', 'flight', 'car', 'bike', 'mixed'] as const;

/** Trimmed optional text: empty string becomes null so users can clear a field. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** ?page=1&limit=20 with sane bounds. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
