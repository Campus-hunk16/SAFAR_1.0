import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Map as MapIcon, Plus, RefreshCw, Search } from 'lucide-react';
import TripCard from '../../components/trips/TripCard';
import ButtonLink from '../../components/ui/ButtonLink';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fetchTrips } from '../../services/tripService';
import { getErrorMessage } from '../../services/api';
import type { TripStatus, TripSummary } from '../../types/trip';

type Tab = '' | TripStatus | 'saved';
const TABS: { value: Tab; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'saved', label: 'Saved' },
];

export default function TripsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? '') as Tab;
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebouncedValue(search.trim(), 300);
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setTrips(null);
    setError(null);
    fetchTrips({
      status: status && status !== 'saved' ? status : undefined,
      saved: status === 'saved' ? true : undefined,
      q: q || undefined,
      limit: 50,
    })
      .then(({ items }) => active && setTrips(items))
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [status, q, reload]);

  const setStatus = (s: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (s) n.set('status', s);
      else n.delete('status');
      return n;
    });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Trips</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">My trips</h1>
        </div>
        <ButtonLink to="/trips/new">
          <Plus className="h-4 w-4" aria-hidden /> Plan a new trip
        </ButtonLink>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Filter by status" className="flex gap-1 rounded-xl border border-line bg-white p-1">
          {TABS.map((t) => (
            <button
              key={t.label}
              role="tab"
              aria-selected={status === t.value}
              onClick={() => setStatus(t.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${status === t.value ? 'bg-primary text-white' : 'text-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search trips"
            aria-label="Search trips"
            className="h-10 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-sm focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <div className="space-y-3">
          <Alert variant="error">{error}</Alert>
          <Button variant="secondary" onClick={() => setReload((r) => r + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Try again
          </Button>
        </div>
      ) : trips === null ? (
        <div className="grid gap-3 md:grid-cols-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : trips.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={status || q ? 'No trips match' : 'No trips yet'}
          description={status || q ? 'Try another filter or search.' : 'Create your first solo trip and let SAFAR plan the days for you.'}
          action={!status && !q ? <ButtonLink to="/trips/new">Plan a trip</ButtonLink> : undefined}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {trips.map((t) => (
            <Link key={t.id} to={`/trips/${t.id}`} className="block rounded-xl focus-visible:ring-4 focus-visible:ring-primary-100">
              <TripCard trip={t} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
