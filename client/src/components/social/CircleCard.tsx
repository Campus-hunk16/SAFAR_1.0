import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import { PersonChip } from './SocialBits';
import type { Circle } from '../../services/socialService';
import { capitalize } from '../../constants/travel';
import { formatDateOnly } from '../../utils/format';

export const CIRCLE_STATUS: Record<Circle['status'], { label: string; tone: 'primary' | 'success' | 'warning' | 'neutral' | 'danger' }> = {
  open: { label: 'Open', tone: 'success' },
  closed: { label: 'Not taking new members', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  completed: { label: 'Completed', tone: 'neutral' },
  removed: { label: 'Removed', tone: 'danger' },
};

export default function CircleCard({ circle }: { circle: Circle }) {
  const s = CIRCLE_STATUS[circle.status];
  const full = circle.status === 'open' && circle.spotsLeft === 0;
  return (
    <Link to={`/community/circles/${circle.id}`} className="block h-full">
      <Card padding="sm" interactive className="flex h-full flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">{capitalize(circle.interest)}</Badge>
          {circle.myRole && <Badge tone="neutral">{circle.myRole === 'host' ? 'You host' : 'Joined'}</Badge>}
          {circle.status !== 'open' ? <Badge tone={s.tone}>{s.label}</Badge> : full && <Badge tone="warning">Full</Badge>}
        </div>
        <h3 className="font-semibold">{circle.title}</h3>
        <p className="line-clamp-2 flex-1 text-sm text-muted">{circle.description}</p>
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-muted" aria-hidden /> {formatDateOnly(circle.activityDate, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
          <p className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-muted" aria-hidden /> {circle.city}</p>
          <p className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-muted" aria-hidden /> {circle.memberCount} / {circle.maxMembers} people
            {circle.status === 'open' && circle.spotsLeft > 0 && <span className="text-muted">· {circle.spotsLeft} spot{circle.spotsLeft === 1 ? '' : 's'} left</span>}
          </p>
        </div>
        <div className="border-t border-line pt-2">
          <PersonChip person={circle.host} suffix="· host" />
        </div>
      </Card>
    </Link>
  );
}
