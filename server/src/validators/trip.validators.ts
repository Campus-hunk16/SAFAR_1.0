import { z } from 'zod';
import {
  ACCOMMODATION_TYPES,
  INTERESTS,
  TRANSPORT_TYPES,
  TRAVEL_MOODS,
  TRAVEL_STYLES,
  optionalText,
  paginationSchema,
} from './common.js';
import { isRealDate } from '../utils/dates.js';

const dateOnly = z.string().refine(isRealDate, 'Use a valid date (YYYY-MM-DD)');

/** INR amount: up to 2 decimals, 0 – 1 crore. Accepts numbers or numeric strings. */
const money = z.coerce
  .number({ error: 'Enter an amount in rupees' })
  .min(0, 'Budget cannot be negative')
  .max(10_000_000, 'Budget is too large')
  .refine((n) => Number.isInteger(Number((n * 100).toFixed(6))), 'Use at most 2 decimal places');

const tripFields = {
  destinationId: z.uuid().nullable().optional(),
  destinationName: z.string().trim().min(2, 'Where are you going?').max(150),
  title: optionalText(150),
  startingCity: optionalText(120),
  totalBudget: money,
  durationDays: z.coerce.number().int().min(1, 'At least 1 day').max(60, 'At most 60 days'),
  startDate: dateOnly.nullable().optional(),
  endDate: dateOnly.nullable().optional(),
  travellers: z.coerce.number().int().min(1).max(20).default(1),
  travelStyle: z.enum(TRAVEL_STYLES).nullable().optional(),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).transform((l) => [...new Set(l)]).optional(),
  mood: z.enum(TRAVEL_MOODS).nullable().optional(),
  accommodationPreference: z.enum(ACCOMMODATION_TYPES).nullable().optional(),
  transportationPreference: z.enum(TRANSPORT_TYPES).nullable().optional(),
  notes: optionalText(2000),
};

export const createTripSchema = z.object(tripFields);

/** Partial update — at least one field. Date/duration consistency is checked against the merged trip in the service. */
export const updateTripSchema = z
  .object({ ...tripFields, travellers: z.coerce.number().int().min(1).max(20).optional() })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

export const tripListQuerySchema = paginationSchema.extend({
  status: z.enum(['upcoming', 'ongoing', 'completed']).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['start_date', 'newest', 'budget']).default('start_date'),
  saved: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

export const tripIdSchema = z.uuid('Invalid trip id');

export type CreateTripInput = z.infer<typeof createTripSchema>;
export type UpdateTripInput = z.infer<typeof updateTripSchema>;
export type TripListQuery = z.infer<typeof tripListQuerySchema>;
