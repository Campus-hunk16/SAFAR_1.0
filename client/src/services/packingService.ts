import { api, type ApiSuccess } from './api';

export const PACKING_CATEGORIES = ['clothing', 'toiletries', 'documents', 'electronics', 'health', 'accessories', 'other'] as const;
export type PackingCategory = (typeof PACKING_CATEGORIES)[number];

export interface PackingItem {
  id: string;
  category: PackingCategory;
  name: string;
  quantity: number;
  isPacked: boolean;
  source: 'ai' | 'user';
  createdAt: string;
}

export interface PackingList {
  items: PackingItem[];
  progress: { packed: number; total: number; percent: number };
}

export async function fetchPacking(tripId: string): Promise<PackingList> {
  return (await api.get<ApiSuccess<PackingList>>(`/trips/${tripId}/packing`)).data.data;
}

export async function addPackingItem(tripId: string, item: { category: PackingCategory; name: string; quantity: number }): Promise<PackingItem> {
  return (await api.post<ApiSuccess<PackingItem>>(`/trips/${tripId}/packing`, item)).data.data;
}

export async function updatePackingItem(
  id: string,
  patch: Partial<Pick<PackingItem, 'category' | 'name' | 'quantity' | 'isPacked'>>,
): Promise<PackingItem> {
  return (await api.put<ApiSuccess<PackingItem>>(`/packing/${id}`, patch)).data.data;
}

export async function deletePackingItem(id: string): Promise<void> {
  await api.delete(`/packing/${id}`);
}

/** AI suggestions are added to the list; existing items are never changed. */
export async function generatePacking(tripId: string): Promise<PackingList & { added: number; skippedDuplicates: number }> {
  return (await api.post<ApiSuccess<PackingList & { added: number; skippedDuplicates: number }>>(`/trips/${tripId}/packing/generate`, undefined, { timeout: 120_000 })).data.data;
}
