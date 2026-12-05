export interface DestinationImage {
  url: string;
  alt: string;
  credit: string | null;
}

export interface DestinationCard {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  country: string;
  shortDescription: string;
  budgetLevel: 'budget' | 'moderate' | 'premium' | 'luxury';
  estDailyBudgetMin: string | null;
  estDailyBudgetMax: string | null;
  bestTimeToVisit: string | null;
  categories: { name: string; slug: string }[];
  image: DestinationImage | null;
  favoriteCount: number;
  isFavorite?: boolean;
}

export interface DestinationDetail extends DestinationCard {
  description: string;
  attractions: string[];
  activities: string[];
  foodRecommendations: string[];
  travelTips: string[];
  personalities: string[];
  interests: string[];
  travelStyles: string[];
  images: DestinationImage[];
  related: DestinationCard[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  destinationCount: number;
}

export interface DestinationFacets {
  countries: string[];
  states: string[];
  travelStyles: string[];
}

export interface DestinationFilters {
  q?: string;
  category?: string[];
  budget?: string[];
  personality?: string;
  interests?: string[];
  style?: string[];
  country?: string;
  state?: string;
  sort?: 'popular' | 'name' | 'budget_low' | 'budget_high';
  page?: number;
  limit?: number;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
