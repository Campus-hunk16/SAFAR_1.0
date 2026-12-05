import { NavLink } from 'react-router-dom';
import { MessagesSquare, UsersRound } from 'lucide-react';

const tab = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-primary text-white' : 'text-muted hover:bg-primary-50 hover:text-ink'}`;

export default function CommunityTabs() {
  return (
    <nav aria-label="Community" className="flex gap-1">
      <NavLink to="/community" end className={tab}>
        <MessagesSquare className="h-4 w-4" aria-hidden /> Feed
      </NavLink>
      <NavLink to="/community/circles" className={tab}>
        <UsersRound className="h-4 w-4" aria-hidden /> Travel circles
      </NavLink>
    </nav>
  );
}
