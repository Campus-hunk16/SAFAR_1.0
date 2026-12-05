import { api, type ApiSuccess } from './api';
import type {
  Category,
  DestinationCard,
  DestinationDetail,
  DestinationFacets,
  DestinationFilters,
  PageMeta,
} from '../types/destination';

/** Turns filter arrays into the comma lists the API expects, dropping empty values. */
export function toQueryParams(filters: DestinationFilters): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length) out[key] = value.join(',');
    } else {
      out[key] = value as string | number;
    }
  }
  return out;
}

export async function fetchDestinations(filters: DestinationFilters = {}) {
  const res = await api.get<ApiSuccess<DestinationCard[]>>('/destinations', { params: toQueryParams(filters) });
  return { items: res.data.data, meta: res.data.meta as unknown as PageMeta };
}

export async function fetchDestination(idOrSlug: string): Promise<DestinationDetail> {
  const res = await api.get<ApiSuccess<DestinationDetail>>(`/destinations/${encodeURIComponent(idOrSlug)}`);
  return res.data.data;
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await api.get<ApiSuccess<Category[]>>('/categories');
  return res.data.data;
}

export async function fetchFacets(): Promise<DestinationFacets> {
  const res = await api.get<ApiSuccess<DestinationFacets>>('/destinations/facets');
  return res.data.data;
}

export async function setFavorite(destinationId: string, favorite: boolean): Promise<void> {
  if (favorite) await api.post(`/destinations/favorites/${destinationId}`);
  else await api.delete(`/destinations/favorites/${destinationId}`);
}
