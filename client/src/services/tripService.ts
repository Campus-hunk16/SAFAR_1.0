import { api, type ApiSuccess } from './api';
import type { PageMeta } from '../types/destination';
import type { Itinerary, ItineraryDay, TripDetail, TripInput, TripStatus, TripSummary } from '../types/trip';

export async function createTrip(input: TripInput): Promise<TripDetail> {
  const res = await api.post<ApiSuccess<TripDetail>>('/trips', input);
  return res.data.data;
}

export async function updateTrip(id: string, input: Partial<TripInput>): Promise<TripDetail> {
  const res = await api.put<ApiSuccess<TripDetail>>(`/trips/${id}`, input);
  return res.data.data;
}

export async function deleteTrip(id: string): Promise<void> {
  await api.delete(`/trips/${id}`);
}

export async function fetchTrip(id: string): Promise<TripDetail> {
  const res = await api.get<ApiSuccess<TripDetail>>(`/trips/${id}`);
  return res.data.data;
}

export async function fetchTrips(
  params: { status?: TripStatus; saved?: boolean; q?: string; page?: number; limit?: number; sort?: string } = {},
) {
  const res = await api.get<ApiSuccess<TripSummary[]>>('/trips', { params });
  return { items: res.data.data, meta: res.data.meta as unknown as PageMeta };
}

export async function fetchItinerary(tripId: string): Promise<Itinerary | null> {
  const res = await api.get<ApiSuccess<Itinerary | null>>(`/trips/${tripId}/itinerary`);
  return res.data.data;
}

/** AI generation can take a while — allow up to 3 minutes (the server retries once and may fall back to another model). */
export async function generateItinerary(tripId: string): Promise<Itinerary> {
  const res = await api.post<ApiSuccess<Itinerary>>(`/trips/${tripId}/itinerary/generate`, undefined, { timeout: 180_000 });
  return res.data.data;
}

export async function saveItinerary(
  tripId: string,
  itinerary: { summary: string; totalEstimatedCost: number; days: ItineraryDay[] },
): Promise<Itinerary> {
  // Send the plain structure the API validates (numbers, no ids/dates).
  const body = {
    summary: itinerary.summary,
    totalEstimatedCost: itinerary.totalEstimatedCost,
    days: itinerary.days.map((d) => ({
      dayNumber: d.dayNumber,
      title: d.title,
      estimatedCost: Number(d.estimatedCost) || 0,
      travelTips: d.travelTips,
      alternatives: d.alternatives,
      activities: d.activities.map((a) => ({
        timeOfDay: a.timeOfDay,
        title: a.title,
        description: a.description ?? '',
        placeName: a.placeName ?? '',
        category: a.category,
        estimatedCost: Number(a.estimatedCost) || 0,
      })),
    })),
  };
  const res = await api.put<ApiSuccess<Itinerary>>(`/trips/${tripId}/itinerary`, body);
  return res.data.data;
}
