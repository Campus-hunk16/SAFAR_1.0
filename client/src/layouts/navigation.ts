import { BookHeart, Compass, HeartHandshake, LayoutDashboard, Map, UsersRound, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/**
 * Signed-in navigation. Items are added here as each module ships, so the
 * menu never links to a page that doesn't exist yet.
 */
export const appNavItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/trips', label: 'Trips', icon: Map },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/shivi', label: 'Shivi', icon: HeartHandshake },
  { to: '/journal', label: 'Journal', icon: BookHeart },
  { to: '/community', label: 'Community', icon: UsersRound },
];
