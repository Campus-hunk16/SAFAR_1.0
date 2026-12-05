import { z } from 'zod';
import { AVATARS } from '../services/user.mapper.js';
import { BUDGET_LEVELS, INTERESTS, TRAVEL_MOODS, TRAVEL_PACES, TRAVEL_PERSONALITIES, optionalText } from './common.js';

const interests = z
  .array(z.enum(INTERESTS))
  .max(INTERESTS.length)
  .transform((list) => [...new Set(list)]);

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    homeCity: optionalText(120),
    bio: optionalText(500),
    travelPersonality: z.enum(TRAVEL_PERSONALITIES).nullable().optional(),
    dreamDestination: optionalText(150),
    avatar: z.enum(AVATARS).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

export const updatePreferencesSchema = z
  .object({
    interests: interests.optional(),
    preferredBudget: z.enum(BUDGET_LEVELS).nullable().optional(),
    travelMood: z.enum(TRAVEL_MOODS).nullable().optional(),
    travelPace: z.enum(TRAVEL_PACES).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

/** Onboarding: personality is required, everything else may be skipped. */
export const onboardingSchema = z.object({
  travelPersonality: z.enum(TRAVEL_PERSONALITIES, { error: 'Choose the travel personality that fits you best' }),
  interests: interests.default([]),
  preferredBudget: z.enum(BUDGET_LEVELS).nullable().default(null),
  travelMood: z.enum(TRAVEL_MOODS).nullable().default(null),
  travelPace: z.enum(TRAVEL_PACES).nullable().default(null),
  dreamDestination: optionalText(150).default(null),
  homeCity: optionalText(120).default(null),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
