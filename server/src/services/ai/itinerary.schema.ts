import { z } from 'zod';

export const TIME_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export const ACTIVITY_CATEGORIES = ['activity', 'sightseeing', 'food', 'transport', 'rest', 'other'] as const;

/** JSON Schema sent to Gemini (structured output). Mirrors `aiItinerarySchema` below. */
export const itineraryJsonSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Two or three warm, practical sentences about the whole trip.' },
    totalEstimatedCost: { type: 'number', description: 'Sum of all day costs in INR for all travellers.' },
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayNumber: { type: 'integer' },
          title: { type: 'string', description: 'Short theme for the day.' },
          estimatedCost: {
            type: 'number',
            description: "INR for all travellers: that day's food, local transport, activities and that night's stay (if any).",
          },
          activities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                timeOfDay: { type: 'string', enum: [...TIME_SLOTS] },
                title: { type: 'string' },
                description: { type: 'string' },
                placeName: { type: 'string' },
                category: { type: 'string', enum: [...ACTIVITY_CATEGORIES] },
                estimatedCost: { type: 'number' },
              },
              required: ['timeOfDay', 'title', 'description', 'placeName', 'category', 'estimatedCost'],
            },
          },
          travelTips: { type: 'array', items: { type: 'string' } },
          alternatives: { type: 'array', items: { type: 'string' } },
        },
        required: ['dayNumber', 'title', 'estimatedCost', 'activities', 'travelTips', 'alternatives'],
      },
    },
  },
  required: ['summary', 'totalEstimatedCost', 'days'],
} as const;

const cost = z.number().min(0).max(10_000_000).transform((n) => Math.round(n * 100) / 100);

export const activitySchema = z.object({
  timeOfDay: z.enum(TIME_SLOTS),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(''),
  placeName: z.string().trim().max(200).default(''),
  category: z.enum(ACTIVITY_CATEGORIES).default('activity'),
  estimatedCost: cost.default(0),
});

export const daySchema = z.object({
  dayNumber: z.number().int().min(1),
  title: z.string().trim().min(2).max(150),
  estimatedCost: cost,
  activities: z.array(activitySchema).min(1).max(12),
  travelTips: z.array(z.string().trim().min(2).max(300)).max(6).default([]),
  alternatives: z.array(z.string().trim().min(2).max(300)).max(6).default([]),
});

export const aiItinerarySchema = z.object({
  summary: z.string().trim().min(10).max(1500),
  totalEstimatedCost: cost,
  days: z.array(daySchema).min(1).max(60),
});

export type AiItinerary = z.infer<typeof aiItinerarySchema>;

/** Most activities a day may hold for each travel pace — keeps days realistic. */
export const MAX_ACTIVITIES_PER_DAY = { slow: 5, balanced: 7, fast: 9 } as const;

/**
 * Business rules Zod can't express. Returns human-readable problems (empty =
 * valid). These are fed back to Gemini on retry so it can correct itself.
 */
export function findItineraryProblems(
  it: AiItinerary,
  rules: { durationDays: number; totalBudget: number; pace: keyof typeof MAX_ACTIVITIES_PER_DAY },
): string[] {
  const problems: string[] = [];

  if (it.days.length !== rules.durationDays) {
    problems.push(`The trip is ${rules.durationDays} day(s) but the itinerary has ${it.days.length}.`);
  }
  it.days.forEach((d, i) => {
    if (d.dayNumber !== i + 1) problems.push(`Days must be numbered 1..${it.days.length} in order (found ${d.dayNumber} at position ${i + 1}).`);
    for (const slot of TIME_SLOTS) {
      if (!d.activities.some((a) => a.timeOfDay === slot)) problems.push(`Day ${i + 1} has no ${slot} plan.`);
    }
    const max = MAX_ACTIVITIES_PER_DAY[rules.pace];
    if (d.activities.length > max) problems.push(`Day ${i + 1} has ${d.activities.length} activities; keep it to ${max} or fewer for a ${rules.pace} pace.`);
    if (!d.activities.some((a) => a.category === 'food')) problems.push(`Day ${i + 1} needs at least one food or cafe recommendation.`);
  });

  // Respect the budget (5% tolerance for rounding in estimates).
  const total = it.days.reduce((sum, d) => sum + d.estimatedCost, 0);
  if (rules.totalBudget > 0 && total > rules.totalBudget * 1.05) {
    problems.push(`Day costs add up to ₹${Math.round(total)}, above the ₹${rules.totalBudget} budget. Reduce costs.`);
  }

  // Avoid recommending the same place on multiple days (meals/transport/rest excluded).
  const seen = new Map<string, number>();
  it.days.forEach((d, i) => {
    for (const a of d.activities) {
      if (!['sightseeing', 'activity'].includes(a.category)) continue;
      const key = (a.placeName || a.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!key) continue;
      const firstDay = seen.get(key);
      if (firstDay !== undefined && firstDay !== i + 1) problems.push(`"${a.placeName || a.title}" appears on day ${firstDay} and day ${i + 1}; avoid repeats.`);
      else seen.set(key, i + 1);
    }
  });

  return problems;
}
