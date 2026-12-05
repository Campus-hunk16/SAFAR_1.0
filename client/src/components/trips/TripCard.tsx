import { BookmarkCheck, CalendarDays, Clock, MapPin, Wallet } from 'lucide-react';
import Badge from '../ui/Badge';
import type { TripSummary, TripStatus } from '../../types/trip';
import { formatDateRange, formatINR } from '../../utils/format';

const statusBadge: Record<TripStatus, { label: string; tone: 'primary' | 'success' | 'neutral' }> = {
  upcoming: { label: 'Upcoming', tone: 'primary' },
  ongoing: { label: 'Ongoing', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
};

/** Compact horizontal trip row used on the dashboard (and later in Saved Trips). */
export default function TripCard({ trip }: { trip: TripSummary }) {
  const dates = formatDateRange(trip.startDate, trip.endDate);
  const badge = statusBadge[trip.status];
  return (
    <article className="flex gap-3 rounded-xl border border-line bg-white p-3 transition-colors hover:border-primary-200">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-primary-200 to-primary">
        {trip.image && <img src={trip.image.url} alt={trip.image.alt} loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-1.5 font-semibold">
            <span className="truncate">{trip.title || trip.destinationName}</span>
            {trip.isSaved && <BookmarkCheck className="h-4 w-4 shrink-0 text-primary" aria-label="Saved" />}
          </h3>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
          {trip.destinationName}
          {trip.country ? `, ${trip.country}` : ''}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
          <span className="flex items-center gap-1">
            <CalendarDays className="h-3 w-3" aria-hidden /> {dates ?? 'Dates not set'}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden /> {trip.durationDays} {trip.durationDays === 1 ? 'day' : 'days'}
          </span>
          <span className="flex items-center gap-1">
            <Wallet className="h-3 w-3" aria-hidden /> {formatINR(trip.totalBudget)}
          </span>
        </p>
      </div>
    </article>
  );
}
