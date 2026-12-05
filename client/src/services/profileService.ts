import { api, type ApiSuccess } from './api';
import type { AvatarKey } from '../constants/avatars';
import type { MeResponse, TravelPersonality, UserPreferences } from '../types/auth';

export interface OnboardingInput {
  travelPersonality: TravelPersonality;
  interests: string[];
  preferredBudget: UserPreferences['preferredBudget'];
  travelMood: string | null;
  travelPace: UserPreferences['travelPace'];
  dreamDestination: string | null;
  homeCity: string | null;
}

export interface ProfileInput {
  fullName?: string;
  homeCity?: string | null;
  bio?: string | null;
  travelPersonality?: TravelPersonality | null;
  dreamDestination?: string | null;
  avatar?: AvatarKey | null;
}

export async function completeOnboarding(input: OnboardingInput): Promise<MeResponse> {
  const res = await api.post<ApiSuccess<MeResponse>>('/profile/onboarding', input);
  return res.data.data;
}

export async function updateProfile(input: ProfileInput): Promise<MeResponse> {
  return (await api.put<ApiSuccess<MeResponse>>('/profile', input)).data.data;
}

export async function updatePreferences(input: Partial<UserPreferences>): Promise<MeResponse> {
  return (await api.put<ApiSuccess<MeResponse>>('/profile/preferences', input)).data.data;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  // Not an auth-refresh request: a 401 here means "session expired", which the interceptor handles normally.
  return (await api.put<ApiSuccess<{ message: string }>>('/auth/password', { currentPassword, newPassword })).data.data.message;
}

export async function setTripSaved(tripId: string, saved: boolean): Promise<void> {
  if (saved) await api.post('/saved-trips', { tripId });
  else await api.delete(`/saved-trips/${tripId}`);
}
