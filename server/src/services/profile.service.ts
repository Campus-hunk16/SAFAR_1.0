import { withTransaction } from '../database/db.js';
import { getCurrentUser } from './auth.service.js';
import { avatarToDb } from './user.mapper.js';
import type { OnboardingInput, UpdatePreferencesInput, UpdateProfileInput } from '../validators/profile.validators.js';

/**
 * Builds "col = $n" pairs only for fields that were actually sent, so a
 * partial update never wipes other columns. Column names come from fixed
 * maps below (never from user input), so this is safe from SQL injection.
 */
function buildSet(map: Record<string, string>, input: Record<string, unknown>, startIndex = 2) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(map)) {
    if (input[key] !== undefined) {
      values.push(input[key]);
      sets.push(`${column} = $${startIndex + values.length - 1}`);
    }
  }
  return { sets, values };
}

const PROFILE_COLUMNS = {
  avatarUrl: 'avatar_url',
  homeCity: 'home_city',
  bio: 'bio',
  travelPersonality: 'travel_personality',
  dreamDestination: 'dream_destination',
};

const PREFERENCE_COLUMNS = {
  interests: 'interests',
  preferredBudget: 'preferred_budget',
  travelMood: 'travel_mood',
  travelPace: 'travel_pace',
};

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  await withTransaction(async (client) => {
    if (input.fullName !== undefined) {
      await client.query('UPDATE users SET full_name = $2 WHERE id = $1', [userId, input.fullName]);
    }
    // Built-in avatars are stored as "avatar:<key>" (never a user-supplied URL).
    const withAvatar = { ...input, avatarUrl: input.avatar === undefined ? undefined : avatarToDb(input.avatar) };
    const { sets, values } = buildSet(PROFILE_COLUMNS, withAvatar);
    if (sets.length) {
      // Upsert keeps working even for accounts created before profiles existed.
      await client.query('INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      await client.query(`UPDATE user_profiles SET ${sets.join(', ')} WHERE user_id = $1`, [userId, ...values]);
    }
  });
  return getCurrentUser(userId);
}

export async function updatePreferences(userId: string, input: UpdatePreferencesInput) {
  await withTransaction(async (client) => {
    const { sets, values } = buildSet(PREFERENCE_COLUMNS, input);
    await client.query('INSERT INTO preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    await client.query(`UPDATE preferences SET ${sets.join(', ')} WHERE user_id = $1`, [userId, ...values]);
  });
  return getCurrentUser(userId);
}

/** Saves all onboarding answers atomically and marks onboarding complete. */
export async function completeOnboarding(userId: string, input: OnboardingInput) {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO user_profiles (user_id, travel_personality, dream_destination, home_city)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
         SET travel_personality = EXCLUDED.travel_personality,
             dream_destination  = EXCLUDED.dream_destination,
             home_city          = EXCLUDED.home_city`,
      [userId, input.travelPersonality, input.dreamDestination, input.homeCity],
    );
    await client.query(
      `INSERT INTO preferences (user_id, interests, preferred_budget, travel_mood, travel_pace)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
         SET interests = EXCLUDED.interests, preferred_budget = EXCLUDED.preferred_budget,
             travel_mood = EXCLUDED.travel_mood, travel_pace = EXCLUDED.travel_pace`,
      [userId, input.interests, input.preferredBudget, input.travelMood, input.travelPace],
    );
    await client.query('UPDATE users SET onboarding_completed = true WHERE id = $1', [userId]);
  });
  return getCurrentUser(userId);
}
