import type { DestinationImage } from './destination';

export type TripStatus = 'upcoming' | 'ongoing' | 'completed';

export interface TripSummary {
  id: string;
  title: string | null;
  destinationName: string;
  destinationId: string | null;
  startingCity: string | null;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null;
  durationDays: number;
  totalBudget: string;
  travellers: number;
  travelStyle: string | null;
  status: TripStatus;
  country: string | null;
  image: DestinationImage | null;
  isSaved: boolean;
  createdAt: string;
}

export interface TripDetail extends TripSummary {
  destinationSlug: string | null;
  interests: string[];
  mood: string | null;
  accommodationPreference: string | null;
  transportationPreference: string | null;
  notes: string | null;
  hasItinerary: boolean;
  updatedAt: string;
}

/** Body for POST /trips and PUT /trips/:id. */
export interface TripInput {
  destinationId?: string | null;
  destinationName: string;
  title?: string | null;
  startingCity?: string | null;
  totalBudget: number;
  durationDays: number;
  startDate?: string | null;
  endDate?: string | null;
  travellers: number;
  travelStyle?: string | null;
  interests?: string[];
  mood?: string | null;
  accommodationPreference?: string | null;
  transportationPreference?: string | null;
  notes?: string | null;
}

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';
export type ActivityCategory = 'activity' | 'sightseeing' | 'food' | 'transport' | 'rest' | 'other';

export interface ItineraryActivity {
  id?: string;
  timeOfDay: TimeOfDay;
  title: string;
  description: string | null;
  placeName: string | null;
  category: ActivityCategory;
  estimatedCost: string | number;
}

export interface ItineraryDay {
  id?: string;
  dayNumber: number;
  date: string | null;
  title: string;
  estimatedCost: string | number;
  travelTips: string[];
  alternatives: string[];
  activities: ItineraryActivity[];
}

export interface Itinerary {
  id: string;
  summary: string;
  totalEstimatedCost: string;
  model: string | null;
  generatedAt: string;
  updatedAt: string;
  days: ItineraryDay[];
}
