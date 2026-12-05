import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Bookmark,
  Building2,
  Compass,
  Globe2,
  Heart,
  HeartHandshake,
  History,
  Map as MapIcon,
  MessageCircle,
  Plane,
  PlusCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import Card, { CardHeader } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import StatCard from '../components/ui/StatCard';
import EmptyState from '../components/ui/EmptyState';
import TripCard from '../components/trips/TripCard';
import { Link } from 'react-router-dom';
import DestinationCard, { destinationPath, locationLabel } from '../components/destinations/DestinationCard';
import { useAuth } from '../hooks/useAuth';
import { fetchDashboard, type DashboardData } from '../services/dashboardService';
import { fetchMe } from '../services/authService';
import { getErrorMessage } from '../services/api';
import { PERSONALITIES } from '../constants/travel';
import { firstName, greeting } from '../utils/format';
import type { MeResponse } from '../types/auth';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setData(null);
    Promise.all([fetchDashboard(), fetchMe()])
      .then(([dashboard, profile]) => {
        setData(dashboard);
        setMe(profile);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  useEffect(load, [load]);

  if (!user) return null;
  const personality = PERSONALITIES.find((p) => p.value === me?.profile.travelPersonality);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{greeting()},</p>
          <h1 className="text-2xl font-bold sm:text-3xl">{firstName(user.fullName)} 👋</h1>
        </div>
        {personality && (
          <Badge>
            <personality.icon className="h-3.5 w-3.5" aria-hidden /> {personality.label}
          </Badge>
        )}
      </header>

      {error && (
        <div className="space-y-3">
          <Alert variant="error" title="We couldn't load your dashboard">
            {error}
          </Alert>
          <Button variant="secondary" onClick={load}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Try again
          </Button>
        </div>
      )}

      {!data && !error && <DashboardSkeleton />}

      {data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-6">
            <section aria-label="Travel statistics" className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard icon={Plane} label="Total trips" value={data.stats.totalTrips} hint={`${data.stats.upcomingTrips} upcoming`} />
              <StatCard icon={Building2} label="Cities explored" value={data.stats.citiesExplored} hint="From completed trips" />
              <StatCard icon={Globe2} label="Countries" value={data.stats.countriesExplored} hint="From completed trips" />
              <StatCard icon={Heart} label="Favourites" value={data.stats.favoriteDestinations} hint="Saved destinations" />
            </section>

            <Card>
              <CardHeader title="Upcoming trips" description="Your next adventures, soonest first." />
              <TripList
                trips={data.upcomingTrips}
                empty={
                  <EmptyState
                    icon={MapIcon}
                    title="No upcoming trips yet"
                    description="Once trip planning opens, the trips you create will appear here with their dates and budgets."
                  />
                }
              />
            </Card>

            <section aria-labelledby="recs-heading">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <h2 id="recs-heading" className="text-lg font-semibold">
                    Recommended for you
                  </h2>
                  <p className="text-sm text-muted">Matched to your travel personality, interests and budget.</p>
                </div>
              </div>
              {data.recommendations.length === 0 ? (
                <EmptyState icon={Compass} title="No recommendations yet" description="Destinations will appear here as the catalogue grows." />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {data.recommendations.map((d) => (
                    <DestinationCard
                      key={d.id}
                      destination={d}
                      showFavorite
                      action={
                        <ul className="flex flex-wrap gap-1.5" aria-label={`Why we recommend ${d.name}`}>
                          {d.reasons.map((r) => (
                            <li key={r} className="flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-xs text-primary-700">
                              <Sparkles className="h-3 w-3" aria-hidden /> {r}
                            </li>
                          ))}
                        </ul>
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            <Card>
              <CardHeader title="Recent trips" description="Completed trips, most recent first." />
              <TripList
                trips={data.recentTrips}
                empty={<EmptyState icon={History} title="No completed trips yet" description="Trips move here automatically once their end date has passed." />}
              />
            </Card>
          </div>

          <aside className="space-y-6">
            <div className="relative overflow-hidden rounded-card bg-primary p-5 text-white shadow-lift">
              <div aria-hidden className="absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/10 blur-xl" />
              <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                <HeartHandshake className="h-5 w-5" aria-hidden />
              </span>
              <h2 className="relative mt-3 text-lg font-semibold text-white">Meet Shivi</h2>
              <p className="relative mt-1 text-sm text-white/80">
                Shivi is SAFAR’s calm, friendly AI travel companion. Ask about destinations, tweak your itinerary, sort your
                budget, or talk through solo-travel nerves — Shivi will know your trip.
              </p>
              <Link
                to="/shivi"
                className="relative mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-primary transition-colors hover:bg-primary-50"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> Chat with Shivi
              </Link>
            </div>

            <Card padding="sm">
              <h2 className="px-1 text-sm font-semibold">Quick actions</h2>
              <ul className="mt-2 space-y-2">
                <QuickAction icon={PlusCircle} title="Plan a new trip" text="Create a trip and generate an AI itinerary" to="/trips/new" />
                <QuickAction icon={MessageCircle} title="Chat with Shivi" text="Your AI travel companion" to="/shivi" />
              </ul>
            </Card>

            <Card padding="sm">
              <h2 className="flex items-center gap-2 px-1 text-sm font-semibold">
                <Bookmark className="h-4 w-4 text-primary" aria-hidden /> Saved trips
              </h2>
              <div className="mt-3">
                <TripList trips={data.savedTrips} empty={<p className="px-1 text-sm text-muted">Trips you bookmark will show up here.</p>} />
              </div>
            </Card>

            <Card padding="sm">
              <h2 className="flex items-center gap-2 px-1 text-sm font-semibold">
                <Heart className="h-4 w-4 text-primary" aria-hidden /> Favourite destinations
              </h2>
              {data.favoriteDestinations.length === 0 ? (
                <p className="mt-3 px-1 text-sm text-muted">Destinations you favourite will show up here.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.favoriteDestinations.map((d) => (
                    <li key={d.id}>
                      <Link to={destinationPath(d)} className="flex items-center gap-3 rounded-lg p-1 transition-colors hover:bg-primary-50">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-primary-100">
                          {d.image && <img src={d.image.url} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{d.name}</p>
                          <p className="truncate text-xs text-muted">{locationLabel(d)}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}

function TripList({ trips, empty }: { trips: DashboardData['upcomingTrips']; empty: ReactNode }) {
  if (trips.length === 0) return <>{empty}</>;
  return (
    <div className="space-y-2">
      {trips.map((t) => (
        <Link key={t.id} to={`/trips/${t.id}`} className="block rounded-xl focus-visible:ring-4 focus-visible:ring-primary-100">
          <TripCard trip={t} />
        </Link>
      ))}
    </div>
  );
}

/**
 * Quick action. With `to` it's a real link; without, the module hasn't shipped
 * yet and it's shown as a clearly-labelled, non-interactive "Soon" item.
 */
function QuickAction({ icon: Icon, title, text, to }: { icon: typeof Plane; title: string; text: string; to?: string }) {
  if (to) {
    return (
      <li>
        <Link to={to} className="flex items-center gap-3 rounded-xl border border-line p-3 transition-colors hover:border-primary-200 hover:bg-primary-50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{title}</p>
            <p className="truncate text-xs text-muted">{text}</p>
          </div>
        </Link>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 rounded-xl border border-dashed border-line p-3" aria-disabled="true">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lavender text-muted">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink/70">{title}</p>
        <p className="truncate text-xs text-muted">{text}</p>
      </div>
      <Badge tone="neutral">Soon</Badge>
    </li>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-card bg-white" />
          ))}
        </div>
        <div className="h-48 animate-pulse rounded-card bg-white" />
        <div className="h-72 animate-pulse rounded-card bg-white" />
      </div>
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-card bg-primary-200" />
        <div className="h-32 animate-pulse rounded-card bg-white" />
      </div>
    </div>
  );
}
