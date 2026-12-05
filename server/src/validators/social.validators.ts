import { z } from 'zod';
import { INTERESTS, optionalText, paginationSchema } from './common.js';
import { isRealDate } from '../utils/dates.js';

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? 'Required' : `Use at least ${min} characters`)
    .max(max, `Use at most ${max} characters`);
const dateOnly = z.string().refine(isRealDate, 'Use a valid date (YYYY-MM-DD)');
const q = z.string().trim().max(100).optional();

/** Partial updates must change at least one field. */
const atLeastOne = <T extends z.ZodRawShape>(shape: T) =>
  z.object(shape).partial().refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

// ---------------------------------------------------------------- journal
export const JOURNAL_MOODS = ['happy', 'calm', 'excited', 'grateful', 'curious', 'reflective', 'tired', 'lonely'] as const;

/** Journal photos are links the owner pastes (https only); journals are always private. */
const journalImage = z.url({ protocol: /^https$/, error: 'Use an https:// image link' }).max(500);

const journalShape = {
  title: text(1, 150),
  content: text(1, 20_000),
  entryDate: dateOnly,
  mood: z.enum(JOURNAL_MOODS).nullable(),
  tripId: z.uuid('Invalid trip').nullable(),
  destinationName: optionalText(150),
  images: z.array(journalImage).max(6, 'Add at most 6 photos'),
};
export const createJournalSchema = z.object({
  ...journalShape,
  entryDate: dateOnly.optional(),
  mood: journalShape.mood.optional(),
  tripId: journalShape.tripId.optional(),
  images: journalShape.images.default([]),
});
export const updateJournalSchema = atLeastOne(journalShape);
export const journalQuerySchema = paginationSchema.extend({
  q,
  tripId: z.uuid().optional(),
  mood: z.enum(JOURNAL_MOODS).optional(),
});

// ---------------------------------------------------------------- community
export const postSchema = z.object({
  title: text(3, 150),
  content: text(10, 5000),
  tags: z
    .array(z.enum(INTERESTS))
    .max(5, 'Pick at most 5 tags')
    .default([])
    .transform((t) => [...new Set(t)]),
  destinationId: z.uuid('Invalid destination').nullable().optional(),
});
export const updatePostSchema = atLeastOne({
  title: postSchema.shape.title,
  content: postSchema.shape.content,
  tags: z.array(z.enum(INTERESTS)).max(5, 'Pick at most 5 tags').transform((t) => [...new Set(t)]),
  destinationId: z.uuid('Invalid destination').nullable(),
});
export const postQuerySchema = paginationSchema.extend({
  q,
  tag: z.enum(INTERESTS).optional(),
  destinationId: z.uuid().optional(),
  mine: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
export const commentSchema = z.object({ content: text(1, 2000) });

export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'unsafe', 'misinformation', 'other'] as const;
export const reportSchema = z.object({
  contentType: z.enum(['post', 'comment', 'circle', 'user']),
  contentId: z.uuid('Invalid id'),
  reason: z.enum(REPORT_REASONS),
  details: optionalText(1000),
});

// ---------------------------------------------------------------- circles
export const circleSchema = z.object({
  title: text(3, 150),
  description: text(10, 2000),
  interest: z.enum(INTERESTS),
  city: text(2, 120),
  destinationId: z.uuid('Invalid destination').nullable().optional(),
  activityDate: dateOnly,
  meetingPoint: optionalText(200),
  maxMembers: z.coerce.number().int().min(2, 'At least 2 people').max(20, 'At most 20 people').default(6),
});
export const updateCircleSchema = atLeastOne({
  title: circleSchema.shape.title,
  description: circleSchema.shape.description,
  interest: circleSchema.shape.interest,
  city: circleSchema.shape.city,
  destinationId: z.uuid('Invalid destination').nullable(),
  activityDate: dateOnly,
  meetingPoint: optionalText(200),
  maxMembers: z.coerce.number().int().min(2, 'At least 2 people').max(20, 'At most 20 people'),
});
/** Hosts can pause joining, reopen, or cancel. "removed" is for moderators only. */
export const circleStatusSchema = z.object({ status: z.enum(['open', 'closed', 'cancelled']) });
export const circleQuerySchema = paginationSchema.extend({
  q,
  city: z.string().trim().max(120).optional(),
  interest: z.enum(INTERESTS).optional(),
  destinationId: z.uuid().optional(),
  from: dateOnly.optional(),
});

// ---------------------------------------------------------------- moderation (admin)
export const adminReportQuerySchema = paginationSchema.extend({
  status: z.enum(['open', 'reviewed', 'actioned', 'dismissed']).optional(),
  contentType: z.enum(['post', 'comment', 'circle', 'user']).optional(),
});
export const resolveReportSchema = z.object({ status: z.enum(['reviewed', 'actioned', 'dismissed']) });
export const adminContentQuerySchema = paginationSchema.extend({
  q,
  status: z.enum(['published', 'hidden', 'removed']).optional(),
});
export const contentStatusSchema = z.object({ status: z.enum(['published', 'hidden', 'removed']) });
export const adminCircleStatusSchema = z.object({ status: z.enum(['open', 'closed', 'cancelled', 'removed']) });

export type JournalCreate = z.infer<typeof createJournalSchema>;
export type JournalUpdate = z.infer<typeof updateJournalSchema>;
export type PostInput = z.infer<typeof postSchema>;
export type PostUpdate = z.infer<typeof updatePostSchema>;
export type CircleInput = z.infer<typeof circleSchema>;
export type CircleUpdate = z.infer<typeof updateCircleSchema>;
