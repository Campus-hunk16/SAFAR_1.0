import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  Camera,
  Compass,
  Landmark,
  Lightbulb,
  MapPin,
  PlusCircle,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import FavoriteButton from '../components/destinations/FavoriteButton';
import DestinationCard, { budgetRange, locationLabel } from '../components/destinations/DestinationCard';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import ButtonLink from '../components/ui/ButtonLink';
import EmptyState from '../components/ui/EmptyState';
import { fetchDestination } from '../services/destinationService';
import { getErrorMessage } from '../services/api';
import { BUDGETS, PERSONALITIES, capitalize } from '../constants/travel';
import type { DestinationDetail } from '../types/destination';
import axios from 'axios';

export default function DestinationDetailPage() {
  const { slug = '' } = useParams();
  const [data, setData] = useState<DestinationDetail | null>(null);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [activeImage, setActiveImage] = useState(0);

  const load = useCallback(() => {
    setData(null);
    setError(null);
    setActiveImage(0);
    fetchDestination(slug)
      .then(setData)
      .catch((err) =>
        setError({ message: getErrorMessage(err), notFound: axios.isAxiosError(err) && err.response?.status === 404 }),
      );
  }, [slug]);

  useEffect(() => {
    load();
    window.scrollTo({ top: 0 });
  }, [load]);

  useEffect(() => {
    if (data) document.title = `${data.name} — SAFAR`;
    return () => {
      document.title = 'SAFAR — AI Solo Travel Companion';
    };
  }, [data]);

  if (error) {
    return error.notFound ? (
      <EmptyState
        icon={Compass}
        title="Destination not found"
        description="It may have been removed, or the link is incorrect."
        action={<ButtonLink to="/discover">Browse destinations</ButtonLink>}
      />
    ) : (
      <div className="space-y-3">
        <Alert variant="error">{error.message}</Alert>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </Button>
      </div>
    );
  }

  if (!data) return <DetailSkeleton />;

  const image = data.images[activeImage] ?? data.image;
  const budget = budgetRange(data);
  const budgetLevel = BUDGETS.find((b) => b.value === data.budgetLevel);
  const personalities = PERSONALITIES.filter((p) => data.personalities.includes(p.value));

  return (
    <article className="space-y-8">
      <Link to="/discover" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All destinations
      </Link>

      {/* Hero */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <figure>
          <div className="overflow-hidden rounded-[1.5rem] bg-primary-100 shadow-soft">
            {image ? (
              <img src={image.url} alt={image.alt} className="aspect-[16/10] w-full object-cover" />
            ) : (
              <div className="flex aspect-[16/10] items-center justify-center text-primary">
                <Camera className="h-10 w-10" aria-hidden />
              </div>
            )}
          </div>
          {data.images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto" role="tablist" aria-label="Photos">
              {data.images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  role="tab"
                  aria-selected={i === activeImage}
                  aria-label={`Photo ${i + 1}: ${img.alt}`}
                  onClick={() => setActiveImage(i)}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg ring-2 transition ${i === activeImage ? 'ring-primary' : 'ring-transparent opacity-70 hover:opacity-100'}`}
                >
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {image?.credit && <figcaption className="mt-2 text-[11px] text-muted">Photo: {image.credit}</figcaption>}
        </figure>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {data.categories.map((c) => (
              <Link key={c.slug} to={`/discover?category=${c.slug}`}>
                <Badge>{c.name}</Badge>
              </Link>
            ))}
          </div>
          <div>
            <h1 className="text-3xl font-bold">{data.name}</h1>
            <p className="mt-1 flex items-center gap-1 text-muted">
              <MapPin className="h-4 w-4" aria-hidden /> {[data.city, locationLabel(data)].filter(Boolean).join(', ')}
            </p>
          </div>
          <p className="text-ink/80">{data.shortDescription}</p>

          <dl className="grid grid-cols-2 gap-3">
            <Fact icon={Wallet} label="Estimated daily budget">
              {budget ? (
                <>
                  {budget}
                  <span className="block text-xs font-normal text-muted">per person · estimate{budgetLevel ? ` · ${budgetLevel.label}` : ''}</span>
                </>
              ) : (
                'Not available'
              )}
            </Fact>
            <Fact icon={CalendarRange} label="Best time to visit">
              {data.bestTimeToVisit ?? 'Not available'}
            </Fact>
          </dl>

          <div className="flex flex-wrap gap-2">
            <FavoriteButton destinationId={data.id} destinationName={data.name} initial={!!data.isFavorite} variant="button" />
            {/* Signed-out visitors are sent to log in by the protected /trips/new route, then brought back. */}
            <ButtonLink to={`/trips/new?destination=${encodeURIComponent(data.slug)}`}>
              <PlusCircle className="h-4 w-4" aria-hidden /> Plan a trip here
            </ButtonLink>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <h2 className="text-lg font-semibold">About {data.name}</h2>
            <p className="mt-2 leading-relaxed whitespace-pre-line text-ink/85">{data.description}</p>
          </Card>
          <div className="grid gap-6 md:grid-cols-2">
            <ListCard icon={Landmark} title="Popular attractions" items={data.attractions} />
            <ListCard icon={Sparkles} title="Things to do" items={data.activities} />
            <ListCard icon={UtensilsCrossed} title="Food to try" items={data.foodRecommendations} />
            <ListCard icon={Lightbulb} title="Solo travel tips" items={data.travelTips} />
          </div>
          <p className="text-xs text-muted">
            Budgets are rough estimates for a solo traveller. SAFAR does not show live prices, ticket costs or opening hours —
            please check locally before you go.
          </p>
        </div>

        <aside className="space-y-4">
          {personalities.length > 0 && (
            <Card padding="sm">
              <h2 className="px-1 text-sm font-semibold">Great for</h2>
              <ul className="mt-2 space-y-2">
                {personalities.map((p) => (
                  <li key={p.value} className="flex items-center gap-2 rounded-lg bg-lavender px-3 py-2 text-sm">
                    <p.icon className="h-4 w-4 text-primary" aria-hidden /> {p.label}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {(data.interests.length > 0 || data.travelStyles.length > 0) && (
            <Card padding="sm">
              <h2 className="px-1 text-sm font-semibold">Interests & style</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.interests.map((i) => (
                  <Link key={i} to={`/discover?interests=${encodeURIComponent(i)}`}>
                    <Badge tone="neutral">{capitalize(i)}</Badge>
                  </Link>
                ))}
                {data.travelStyles.map((s) => (
                  <Link key={s} to={`/discover?style=${encodeURIComponent(s)}`}>
                    <Badge>{capitalize(s)}</Badge>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>

      {data.related.length > 0 && (
        <section aria-labelledby="related-heading">
          <h2 id="related-heading" className="mb-4 text-lg font-semibold">
            You might also like
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.related.map((d) => (
              <DestinationCard key={d.id} destination={d} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function Fact({ icon: Icon, label, children }: { icon: typeof Wallet; label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}

function ListCard({ icon: Icon, title, items }: { icon: typeof Wallet; title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100 text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        {title}
      </h2>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm text-ink/85">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading destination">
      <div className="h-4 w-32 animate-pulse rounded bg-primary-100" />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="aspect-[16/10] animate-pulse rounded-[1.5rem] bg-primary-100" />
        <div className="space-y-3">
          <div className="h-8 w-1/2 animate-pulse rounded bg-primary-100" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-primary-50" />
          <div className="h-20 animate-pulse rounded bg-primary-50" />
        </div>
      </div>
    </div>
  );
}
