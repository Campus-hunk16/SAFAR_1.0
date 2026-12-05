import type { AvatarKey } from '../constants/avatars';

export type Role = 'user' | 'admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: 'active' | 'suspended';
  onboardingCompleted: boolean;
  avatar: AvatarKey | null;
  createdAt: string;
}

export interface AuthPayload {
  user: User;
  accessToken: string;
}

export type TravelPersonality = 'peaceful_explorer' | 'social_traveler' | 'adventure_seeker' | 'luxury_flyer';

export interface UserProfile {
  avatar: AvatarKey | null;
  homeCity: string | null;
  bio: string | null;
  travelPersonality: TravelPersonality | null;
  dreamDestination: string | null;
}

export interface UserPreferences {
  interests: string[];
  preferredBudget: 'budget' | 'moderate' | 'premium' | 'luxury' | null;
  travelMood: string | null;
  travelPace: 'slow' | 'balanced' | 'fast' | null;
}

export interface MeResponse {
  user: User;
  profile: UserProfile;
  preferences: UserPreferences;
}
