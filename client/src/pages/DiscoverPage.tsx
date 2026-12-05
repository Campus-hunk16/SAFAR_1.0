import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Compass, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import DestinationCard, { DestinationCardSkeleton } from '../components/destinations/DestinationCard';
import Chip from '../components/ui/Chip';
import Select from '../components/ui/Select';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import EmptyState from '../components/ui/EmptyState';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { fetchCategories, fetchDestinations, fetchFacets } from '../services/destinationService';
import { getErrorMessage } from '../services/api';
import { BUDGETS, INTERESTS, PERSONALITIES, capitalize } from '../constants/travel';
import type { Category, DestinationCard as Destination, DestinationFacets, DestinationFilters, PageMeta } from '../types/destination';

const PAGE_SIZE = 12;
const SORTS = [
  { value: 'popular', label: 'Most popular' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'budget_low', label: 'Budget: low to high' },
  { value: 'budget_high', label: 'Budget: high to low' },
];

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : []);

/** The URL query string is the single source of truth for filters. */
function readFilters(params: URLSearchParams): DestinationFilters {
  return {
    q: params.get('q') ?? undefined,
    category: list(params.get('category')),
    budget: list(params.get('budget')),
    personality: params.get('personality') ?? undefined,
    interests: list(params.get('interests')),
    style: list(params.get('style')),
    country: params.get('country') ?? undefined,
    state: params.get('state') ?? undefined,
    sort: (params.get('sort') as DestinationFilters['sort']) ?? 'popular',
    page: Math.max(1, Number(params.get('page')) || 1),
    limit: PAGE_SIZE,
  };
}

export default function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);

  const [searchText, setSearchText] = useState(filters.q ?? '');
  const debouncedSearch = useDebouncedValue(searchText.trim(), 350);
  const [showFilters, setShowFilters] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [facets, setFacets] = useState<DestinationFacets | null>(null);
  const [items, setItems] = useState<Destination[] | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  /** Update one or more URL params; any filter change returns to page 1. */
  function update(changes: Record<string, string | string[] | undefined>, keepPage = false) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          const str = Array.isArray(value) ? value.join(',') : value;
          if (str) next.set(key, str);
          else next.delete(key);
        }
        if (!keepPage) next.delete('page');
        return next;
      },
      { replace: !keepPage },
    );
  }

  // Push the debounced search text into the URL.
  useEffect(() => {
    if ((filters.q ?? '') !== debouncedSearch) update({ q: debouncedSearch || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  // Filter options (load once).
  useEffect(() => {
    Promise.all([fetchCategories(), fetchFacets()])
      .then(([c, f]) => {
        setCategories(c);
        setFacets(f);
      })
      .catch(() => {
        /* filters still work without option lists; results show their own error */
      });
  }, []);

  // Results — re-run whenever the URL filters change.
  const queryKey = params.toString();
  useEffect(() => {
    let active = true;
    setItems(null);
    setError(null);
    fetchDestinations(filters)
      .then(({ items, meta }) => {
        if (!active) return;
        setItems(items);
        setMeta(meta);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, reloadKey]);

  const toggleIn = (key: 'category' | 'interests', value: string) => {
    const current = filters[key] ?? [];
    update({ [key]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  };

  const activeCount =
    (filters.category?.length ?? 0) +
    (filters.budget?.length ?? 0) +
    (filters.interests?.length ?? 0) +
    (filters.style?.length ?? 0) +
    (filters.personality ? 1 : 0) +
    (filters.country ? 1 : 0) +
    (filters.state ? 1 : 0) +
    (filters.q ? 1 : 0);

  function clearAll() {
    setSearchText('');
    setParams(new URLSearchParams(filters.sort && filters.sort !== 'popular' ? { sort: filters.sort } : {}));
  }

  function goToPage(page: number) {
    update({ page: page > 1 ? String(page) : undefined }, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">Discover</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Find your kind of place</h1>
        <p className="mt-1 text-muted">Search solo-friendly destinations and filter by budget, personality, interests and style.</p>
      </header>

      {/* Search + sort */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by destination, city, state or country"
            aria-label="Search destinations"
            maxLength={100}
            className="h-11 w-full rounded-xl border border-line bg-white pr-10 pl-10 text-sm shadow-soft placeholder:text-muted/70 focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-primary-50 hover:text-ink"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="sort">
            Sort destinations
          </label>
          <select
            id="sort"
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value === 'popular' ? undefined : e.target.value })}
            className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-sm shadow-soft focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none sm:flex-none"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            className="h-11"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            aria-controls="filter-panel"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs text-white">{activeCount}</span>
            )}
          </Button>
        </div>
      </div>

      {/* Category chips */}
      {categories.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Categories">
          {categories.map((c) => (
            <Chip key={c.slug} selected={!!filters.category?.includes(c.slug)} onToggle={() => toggleIn('category', c.slug)}>
              <span className="whitespace-nowrap">
                {c.name} <span className="opacity-60">{c.destinationCount}</span>
              </span>
            </Chip>
          ))}
        </div>
      )}

      {/* Filter panel */}
      {showFilters && (
        <section id="filter-panel" aria-label="Filters" className="animate-fade-up rounded-card border border-line bg-white p-5 shadow-soft">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label="Budget"
              value={filters.budget?.[0] ?? ''}
              onChange={(e) => update({ budget: e.target.value || undefined })}
              placeholder="Any budget"
              options={BUDGETS.map((b) => ({ value: b.value, label: `${b.label} (${b.hint})` }))}
            />
            <Select
              label="Travel personality"
              value={filters.personality ?? ''}
              onChange={(e) => update({ personality: e.target.value || undefined })}
              placeholder="Any personality"
              options={PERSONALITIES.map((p) => ({ value: p.value, label: p.label }))}
            />
            <Select
              label="Travel style"
              value={filters.style?.[0] ?? ''}
              onChange={(e) => update({ style: e.target.value || undefined })}
              placeholder="Any style"
              options={(facets?.travelStyles ?? []).map((s) => ({ value: s, label: capitalize(s) }))}
            />
            <Select
              label="Country"
              value={filters.country ?? ''}
              onChange={(e) => update({ country: e.target.value || undefined })}
              placeholder="Any country"
              options={(facets?.countries ?? []).map((c) => ({ value: c, label: c }))}
            />
            <Select
              label="State"
              value={filters.state ?? ''}
              onChange={(e) => update({ state: e.target.value || undefined })}
              placeholder="Any state"
              options={(facets?.states ?? []).map((s) => ({ value: s, label: s }))}
            />
          </div>
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium">Interests</legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => (
                <Chip key={i} selected={!!filters.interests?.includes(i)} onToggle={() => toggleIn('interests', i)}>
                  {capitalize(i)}
                </Chip>
              ))}
            </div>
          </fieldset>
        </section>
      )}

      {/* Results */}
      <section aria-live="polite" aria-busy={items === null && !error}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {meta && items ? (
              <>
                <span className="font-semibold text-ink">{meta.total}</span> {meta.total === 1 ? 'destination' : 'destinations'}
              </>
            ) : (
              'Searching…'
            )}
          </p>
          {activeCount > 0 && (
            <button type="button" onClick={clearAll} className="text-sm font-medium text-primary hover:underline">
              Clear all filters
            </button>
          )}
        </div>

        {error ? (
          <div className="space-y-3">
            <Alert variant="error">{error}</Alert>
            <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw className="h-4 w-4" aria-hidden /> Try again
            </Button>
          </div>
        ) : items === null ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <DestinationCardSkeleton key={i} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No destinations match these filters"
            description="Try removing a filter or searching for something broader."
            action={
              activeCount > 0 ? (
                <Button variant="secondary" onClick={clearAll}>
                  Clear all filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((d) => (
              <DestinationCard key={d.id} destination={d} showFavorite />
            ))}
          </div>
        )}

        {meta && items && meta.totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-2">
            <Button variant="secondary" size="sm" disabled={meta.page <= 1} onClick={() => goToPage(meta.page - 1)}>
              <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
            </Button>
            <span className="px-2 text-sm text-muted">
              Page {meta.page} of {meta.totalPages}
            </span>
            <Button variant="secondary" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => goToPage(meta.page + 1)}>
              Next <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </nav>
        )}
      </section>
    </div>
  );
}
