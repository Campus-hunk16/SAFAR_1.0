import { z } from 'zod';
import { BUDGET_LEVELS, INTERESTS, TRAVEL_PERSONALITIES, TRAVEL_STYLES, paginationSchema } from './common.js';

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? 'Required' : `Use at least ${min} characters`)
    .max(max, `Use at most ${max} characters`);
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .optional();
const list = (itemMax: number, maxItems: number) =>
  z
    .array(z.string().trim().min(1).max(itemMax))
    .max(maxItems)
    .transform((l) => [...new Set(l)]);
const money = z.coerce
  .number()
  .min(0)
  .max(10_000_000)
  .refine((n) => Number.isInteger(Number((n * 100).toFixed(6))), 'Use at most 2 decimal places')
  .nullable();

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ---------------------------------------------------------------- users
export const adminUserQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['user', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});
export const userStatusSchema = z.object({ status: z.enum(['active', 'suspended']) });
export const userRoleSchema = z.object({ role: z.enum(['user', 'admin']) });

// ---------------------------------------------------------------- trips
export const adminTripQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['upcoming', 'ongoing', 'completed']).optional(),
});

// ---------------------------------------------------------------- destinations
/** Only https images, so the app never loads mixed content or script URLs. */
export const imageSchema = z.object({
  url: z.url({ protocol: /^https$/, error: 'Use an https:// image URL' }).max(1000),
  alt: text(3, 200),
  credit: nullableText(200),
});

export const destinationSchema = z
  .object({
    name: text(2, 120),
    slug: z.string().trim().toLowerCase().max(140).regex(SLUG_RE, 'Lowercase letters, numbers and hyphens only').optional(),
    city: nullableText(100),
    state: nullableText(100),
    country: text(2, 100),
    shortDescription: text(10, 300),
    description: text(30, 5000),
    budgetLevel: z.enum(BUDGET_LEVELS),
    estDailyBudgetMin: money.optional(),
    estDailyBudgetMax: money.optional(),
    bestTimeToVisit: nullableText(200),
    attractions: list(200, 30).default([]),
    activities: list(200, 30).default([]),
    foodRecommendations: list(200, 30).default([]),
    travelTips: list(300, 30).default([]),
    personalities: z.array(z.enum(TRAVEL_PERSONALITIES)).max(4).default([]),
    interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
    travelStyles: z.array(z.enum(TRAVEL_STYLES)).max(TRAVEL_STYLES.length).default([]),
    categoryIds: z.array(z.uuid()).max(9).default([]),
    images: z.array(imageSchema).max(10).default([]),
    isPublished: z.boolean().default(true),
  })
  .refine(
    (d) => d.estDailyBudgetMin == null || d.estDailyBudgetMax == null || d.estDailyBudgetMax >= d.estDailyBudgetMin,
    { message: 'Maximum must be at least the minimum', path: ['estDailyBudgetMax'] },
  );

export const adminDestinationQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  published: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

// ---------------------------------------------------------------- categories
export const categorySchema = z.object({
  name: text(2, 60),
  slug: z.string().trim().toLowerCase().max(60).regex(SLUG_RE, 'Lowercase letters, numbers and hyphens only').optional(),
  description: nullableText(500),
  icon: z.string().trim().max(40).regex(/^[A-Z][A-Za-z0-9]*$/, 'Use a Lucide icon name, e.g. Mountain').nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

// ---------------------------------------------------------------- recommendations
export const recommendationSchema = z.object({
  destinationId: z.uuid(),
  title: text(3, 150),
  reason: nullableText(1000),
  personality: z.enum(TRAVEL_PERSONALITIES).nullable().optional(),
  interest: z.enum(INTERESTS).nullable().optional(),
  priority: z.coerce.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
});

// ---------------------------------------------------------------- feedback
export const FEEDBACK_TYPES = ['feedback', 'bug', 'suggestion'] as const;
export const FEEDBACK_STATUSES = ['new', 'in_review', 'resolved', 'dismissed'] as const;

export const createFeedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES),
  rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  subject: text(3, 150),
  message: text(10, 4000),
});

export const adminFeedbackQuerySchema = paginationSchema.extend({
  status: z.enum(FEEDBACK_STATUSES).optional(),
  type: z.enum(FEEDBACK_TYPES).optional(),
});

export const updateFeedbackSchema = z
  .object({ status: z.enum(FEEDBACK_STATUSES).optional(), adminNote: nullableText(2000) })
  .refine((v) => v.status !== undefined || v.adminNote !== undefined, { message: 'Nothing to update' });

// ---------------------------------------------------------------- logs
export const activityQuerySchema = paginationSchema.extend({
  action: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(40).optional(),
});

export const idSchema = z.uuid('Invalid id');

export type DestinationInput = z.infer<typeof destinationSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type RecommendationInput = z.infer<typeof recommendationSchema>;
