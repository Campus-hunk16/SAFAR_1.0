import { Gem, Leaf, Mountain, Users, type LucideIcon } from 'lucide-react';
import type { TravelPersonality, UserPreferences } from '../types/auth';

/** Keep these lists in sync with server/src/validators/common.ts. */

export const PERSONALITIES: {
  value: TravelPersonality;
  label: string;
  tagline: string;
  traits: string[];
  icon: LucideIcon;
}[] = [
  {
    value: 'peaceful_explorer',
    label: 'Peaceful Explorer',
    tagline: 'Quiet places, slow mornings, long walks.',
    traits: ['Nature', 'Calm', 'Slow travel'],
    icon: Leaf,
  },
  {
    value: 'social_traveler',
    label: 'Social Traveler',
    tagline: 'Good conversations and cosy corners.',
    traits: ['Meeting people', 'Cafes', 'Community'],
    icon: Users,
  },
  {
    value: 'adventure_seeker',
    label: 'Adventure Seeker',
    tagline: 'Trails, peaks and a little adrenaline.',
    traits: ['Trekking', 'Outdoor activities', 'Adventure'],
    icon: Mountain,
  },
  {
    value: 'luxury_flyer',
    label: 'Luxury Flyer',
    tagline: 'Comfort first, every detail considered.',
    traits: ['Premium stays', 'Comfort', 'Luxury experiences'],
    icon: Gem,
  },
];

export const INTERESTS = [
  'photography',
  'cafes',
  'food',
  'street food',
  'history',
  'culture',
  'architecture',
  'nature',
  'trekking',
  'adventure',
  'beaches',
  'spirituality',
  'yoga',
  'wildlife',
  'shopping',
  'nightlife',
  'art',
  'cycling',
] as const;

export type Budget = NonNullable<UserPreferences['preferredBudget']>;
export type Pace = NonNullable<UserPreferences['travelPace']>;

/** Daily ranges are rough guides for a solo traveller in India, not quotes. */
export const BUDGETS: { value: Budget; label: string; hint: string }[] = [
  { value: 'budget', label: 'Budget', hint: 'Under ₹2,000 / day' },
  { value: 'moderate', label: 'Moderate', hint: '₹2,000 – ₹5,000 / day' },
  { value: 'premium', label: 'Premium', hint: '₹5,000 – ₹10,000 / day' },
  { value: 'luxury', label: 'Luxury', hint: '₹10,000+ / day' },
];

export const MOODS = ['calm', 'adventurous', 'curious', 'social', 'reflective', 'indulgent'] as const;

export const PACES: { value: Pace; label: string; hint: string }[] = [
  { value: 'slow', label: 'Slow', hint: '1–2 things a day, lots of downtime' },
  { value: 'balanced', label: 'Balanced', hint: 'A full day with breathing room' },
  { value: 'fast', label: 'Fast', hint: 'See as much as possible' },
];

export const TRAVEL_STYLES = ['peaceful', 'adventure', 'cultural', 'social', 'luxury', 'backpacking', 'spiritual', 'nature', 'city', 'slow'] as const;

export const ACCOMMODATION_TYPES: { value: string; label: string }[] = [
  { value: 'hostel', label: 'Hostel' },
  { value: 'homestay', label: 'Homestay' },
  { value: 'guesthouse', label: 'Guesthouse' },
  { value: 'budget_hotel', label: 'Budget hotel' },
  { value: 'boutique_hotel', label: 'Boutique hotel' },
  { value: 'luxury_hotel', label: 'Luxury hotel' },
];

export const TRANSPORT_TYPES: { value: string; label: string }[] = [
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'flight', label: 'Flight' },
  { value: 'car', label: 'Car / cab' },
  { value: 'bike', label: 'Bike / scooter' },
  { value: 'mixed', label: 'Mix of everything' },
];

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "budget_hotel" → "Budget hotel" */
export const humanize = (s: string | null | undefined) => (s ? capitalize(s.replace(/_/g, ' ')) : '');
