import { addDays } from '../../utils/dates.js';
import { MAX_ACTIVITIES_PER_DAY } from './itinerary.schema.js';

export interface ItineraryContext {
  trip: {
    destinationName: string;
    startingCity: string | null;
    totalBudget: number;
    durationDays: number;
    startDate: string | null;
    travellers: number;
    travelStyle: string | null;
    interests: string[];
    mood: string | null;
    accommodationPreference: string | null;
    transportationPreference: string | null;
    notes: string | null;
  };
  traveller: {
    personality: string | null;
    pace: 'slow' | 'balanced' | 'fast';
    profileInterests: string[];
  };
  destination: {
    country: string;
    state: string | null;
    description: string;
    attractions: string[];
    activities: string[];
    foodRecommendations: string[];
    travelTips: string[];
    bestTimeToVisit: string | null;
  } | null;
}

export const ITINERARY_SYSTEM_INSTRUCTION = `You are SAFAR's itinerary planner for SOLO travellers in India and beyond.
Write practical, realistic, warm plans. Rules you must always follow:
- Return ONLY JSON matching the provided schema.
- All money is in Indian Rupees (INR) and is an ESTIMATE. Never present prices as exact or live.
- Never invent opening hours, ticket prices, phone numbers, bookings or availability. Suggest "check timings locally" instead.
- Do not overload days: respect the traveller's pace, leave time to rest and travel between places.
- Each day needs a morning, afternoon and evening plan, and at least one food or cafe suggestion (category "food").
- Do not recommend the same attraction on more than one day.
- Keep the sum of day costs within the total budget; include local transport and food, and budget for the stay where relevant.
- Day 1 should account for arriving from the starting city; the last day for heading back, where relevant.
- Prefer safe, well-reviewed, solo-friendly options; add practical solo-travel tips.`;

const label = (v: string | null | undefined) => (v ? v.replace(/_/g, ' ') : 'not specified');

export function buildItineraryPrompt(ctx: ItineraryContext, previousProblems: string[] = []): string {
  const { trip, traveller, destination } = ctx;
  const dates = trip.startDate
    ? Array.from({ length: trip.durationDays }, (_, i) => `Day ${i + 1}: ${addDays(trip.startDate!, i)}`).join(', ')
    : 'Dates not fixed yet';
  const interests = [...new Set([...trip.interests, ...traveller.profileInterests])];

  const lines = [
    `Plan a ${trip.durationDays}-day trip to ${trip.destinationName}${destination ? ` (${[destination.state, destination.country].filter(Boolean).join(', ')})` : ''}.`,
    '',
    'TRIP',
    `- Starting from: ${trip.startingCity ?? 'not specified'}`,
    `- Dates: ${dates}`,
    `- Travellers: ${trip.travellers}${trip.travellers === 1 ? ' (solo)' : ''}`,
    `- Total budget: ₹${trip.totalBudget} for everything (≈ ₹${Math.round(trip.totalBudget / trip.durationDays)} per day)`,
    `- Travel style: ${label(trip.travelStyle)}`,
    `- Mood: ${label(trip.mood)}`,
    `- Accommodation preference: ${label(trip.accommodationPreference)}`,
    `- Transport preference: ${label(trip.transportationPreference)}`,
    `- Interests: ${interests.length ? interests.join(', ') : 'open to suggestions'}`,
    trip.notes ? `- Traveller's notes: ${trip.notes}` : null,
    '',
    'TRAVELLER',
    `- Travel personality: ${label(traveller.personality)}`,
    `- Pace: ${traveller.pace} — at most ${MAX_ACTIVITIES_PER_DAY[traveller.pace]} activities per day including meals`,
  ];

  if (destination) {
    lines.push(
      '',
      'VERIFIED DESTINATION NOTES (prefer these places; you may add other well-known ones)',
      `- About: ${destination.description}`,
      `- Attractions: ${destination.attractions.join('; ')}`,
      `- Activities: ${destination.activities.join('; ')}`,
      `- Food: ${destination.foodRecommendations.join('; ')}`,
      `- Tips: ${destination.travelTips.join('; ')}`,
      destination.bestTimeToVisit ? `- Best time to visit: ${destination.bestTimeToVisit}` : '',
    );
  }

  lines.push(
    '',
    `Return exactly ${trip.durationDays} day(s), numbered 1 to ${trip.durationDays}. For each day give a title, an estimatedCost (INR, all travellers),`,
    'activities (each with timeOfDay, title, a one or two sentence description, placeName, category and estimatedCost),',
    '2–3 travelTips and 1–2 alternatives (e.g. a rainy-day or lower-energy option).',
  );

  if (previousProblems.length) {
    lines.push('', 'Your previous answer had these problems. Fix ALL of them:', ...previousProblems.map((p) => `- ${p}`));
  }

  return lines.filter((l) => l !== null).join('\n');
}
