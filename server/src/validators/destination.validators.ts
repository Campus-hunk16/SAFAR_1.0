import { z } from 'zod';
import { BUDGET_LEVELS, INTERESTS, TRAVEL_PERSONALITIES, paginationSchema } from './common.js';

/** Accepts "a,b,c" (or repeated ?x=a&x=b) and returns a trimmed, de-duplicated array. */
const csv = <O extends string>(item: z.ZodType<O, string>, max = 20) =>
  z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(item).max(max))
    .transform((list) => [...new Set(list)])
    .optional();

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/, 'Invalid slug');
const place = z.string().trim().min(1).max(100).optional();

export const destinationQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  city: place,
  state: place,
  country: place,
  category: csv(slug),
  budget: csv(z.enum(BUDGET_LEVELS)),
  personality: z.enum(TRAVEL_PERSONALITIES).optional(),
  interests: csv(z.enum(INTERESTS)),
  style: csv(z.string().trim().min(1).max(40)),
  sort: z.enum(['popular', 'name', 'budget_low', 'budget_high']).default('popular'),
});

export type DestinationQuery = z.infer<typeof destinationQuerySchema>;

/** :idOrSlug — a UUID or a slug. */
export const idOrSlugSchema = z.union([z.uuid(), slug]);
export const uuidParamSchema = z.uuid('Invalid destination id');
