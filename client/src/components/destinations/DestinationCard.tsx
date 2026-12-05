import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, ImageOff, MapPin } from 'lucide-react';
import FavoriteButton from './FavoriteButton';
import type { DestinationCard as Destination } from '../../types/destination';
import { formatINR } from '../../utils/format';

export function budgetRange(d: Pick<Destination, 'estDailyBudgetMin' | 'estDailyBudgetMax'>) {
  if (!d.estDailyBudgetMin || !d.estDailyBudgetMax) return null;
  return `${formatINR(d.estDailyBudgetMin)} – ${formatINR(d.estDailyBudgetMax)}`;
}

export function locationLabel(d: Pick<Destination, 'city' | 'state' | 'country'>) {
  return [d.state ?? d.city, d.country].filter(Boolean).join(', ');
}

export const destinationPath = (d: Pick<Destination, 'slug'>) => `/destinations/${d.slug}`;

interface DestinationCardProps {
  destination: Destination;
  action?: ReactNode;
  /** Link the image and title to the destination page (default true). */
  linked?: boolean;
  /** Show the favourite heart on the image. */
  showFavorite?: boolean;
}

export default function DestinationCard({ destination: d, action, linked = true, showFavorite = false }: DestinationCardProps) {
  const budget = budgetRange(d);
  const image = (
    <div className="relative aspect-[4/3] overflow-hidden bg-primary-100">
      {d.image ? (
        <img
          src={d.image.url}
          alt={d.image.alt}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full items-center justify-center text-primary">
          <ImageOff className="h-8 w-8" aria-hidden />
        </div>
      )}
    </div>
  );

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-line bg-white shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift">
      {linked ? (
        <Link to={destinationPath(d)} tabIndex={-1} aria-hidden="true">
          {image}
        </Link>
      ) : (
        image
      )}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-1.5">
        {d.categories.slice(0, 2).map((c) => (
          <span key={c.slug} className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-ink backdrop-blur">
            {c.name}
          </span>
        ))}
      </div>
      {showFavorite && (
        <div className="absolute top-3 right-3">
          <FavoriteButton destinationId={d.id} destinationName={d.name} initial={!!d.isFavorite} />
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-semibold">
          {linked ? (
            <Link to={destinationPath(d)} className="hover:text-primary focus-visible:text-primary">
              {d.name}
            </Link>
          ) : (
            d.name
          )}
        </h3>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
          <MapPin className="h-3.5 w-3.5" aria-hidden /> {locationLabel(d)}
        </p>
        <p className="mt-2 line-clamp-2 text-sm text-ink/80">{d.shortDescription}</p>
        <div className="mt-auto space-y-1.5 pt-4 text-xs text-muted">
          {budget && (
            <p>
              <span className="font-semibold text-ink">{budget}</span> / day · estimate
            </p>
          )}
          {d.bestTimeToVisit && (
            <p className="flex items-start gap-1">
              <CalendarRange className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> {d.bestTimeToVisit}
            </p>
          )}
        </div>
        {action && <div className="mt-4">{action}</div>}
        {d.image?.credit && <p className="mt-3 truncate text-[10px] text-muted/80">Photo: {d.image.credit}</p>}
      </div>
    </article>
  );
}

export function DestinationCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-white" aria-hidden>
      <div className="aspect-[4/3] animate-pulse bg-primary-100" />
      <div className="space-y-2 p-4">
        <div className="h-5 w-1/2 animate-pulse rounded bg-primary-100" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-primary-50" />
        <div className="h-4 w-full animate-pulse rounded bg-primary-50" />
      </div>
    </div>
  );
}
