import { Camera, Coffee, Compass, Leaf, Map, Mountain, Plane, Sun, Tent, Waves, type LucideIcon } from 'lucide-react';

/** Built-in avatars — keep keys in sync with AVATARS in server/src/services/user.mapper.ts. */
export const AVATARS = ['compass', 'mountain', 'waves', 'leaf', 'sun', 'camera', 'coffee', 'tent', 'plane', 'map'] as const;
export type AvatarKey = (typeof AVATARS)[number];

export const AVATAR_META: Record<AvatarKey, { label: string; icon: LucideIcon; className: string }> = {
  compass: { label: 'Compass', icon: Compass, className: 'bg-primary text-white' },
  mountain: { label: 'Mountain', icon: Mountain, className: 'bg-slate-700 text-white' },
  waves: { label: 'Waves', icon: Waves, className: 'bg-sky-600 text-white' },
  leaf: { label: 'Leaf', icon: Leaf, className: 'bg-emerald-600 text-white' },
  sun: { label: 'Sun', icon: Sun, className: 'bg-amber-500 text-white' },
  camera: { label: 'Camera', icon: Camera, className: 'bg-rose-500 text-white' },
  coffee: { label: 'Coffee', icon: Coffee, className: 'bg-amber-800 text-white' },
  tent: { label: 'Tent', icon: Tent, className: 'bg-lime-700 text-white' },
  plane: { label: 'Plane', icon: Plane, className: 'bg-indigo-500 text-white' },
  map: { label: 'Map', icon: Map, className: 'bg-teal-600 text-white' },
};
