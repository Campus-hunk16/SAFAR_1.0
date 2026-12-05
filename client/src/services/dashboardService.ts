import { api, type ApiSuccess } from './api';
import type { DestinationCard } from '../types/destination';
import type { TripSummary } from '../types/trip';

export interface Recommendation extends DestinationCard {
  reasons: string[];
  score: number;
}

export interface DashboardData {
  stats: {
    totalTrips: number;
    upcomingTrips: number;
    completedTrips: number;
    citiesExplored: number;
    countriesExplored: number;
    favoriteDestinations: number;
    savedTrips: number;
  };
  upcomingTrips: TripSummary[];
  recentTrips: TripSummary[];
  savedTrips: TripSummary[];
  favoriteDestinations: DestinationCard[];
  recommendations: Recommendation[];
}

export async function fetchDashboard(): Promise<DashboardData> {
  const res = await api.get<ApiSuccess<DashboardData>>('/dashboard');
  return res.data.data;
}
