import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Clock,
  Compass,
  HeartHandshake,
  Home,
  Luggage,
  Pencil,
  Route,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  Wand2,
} from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ButtonLink from '../../components/ui/ButtonLink';
import Card from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import FullPageLoader from '../../components/ui/FullPageLoader';
import { ItineraryDays, ItineraryEditor } from '../../components/trips/ItineraryView';
import BudgetPanel from '../../components/trips/BudgetPanel';
import PackingPanel from '../../components/trips/PackingPanel';
import { useToast } from '../../hooks/useToast';
import { deleteTrip, fetchItinerary, fetchTrip, generateItinerary, saveItinerary } from '../../services/tripService';
import { setTripSaved } from '../../services/profileService';
import { getErrorMessage } from '../../services/api';
import { capitalize, humanize } from '../../constants/travel';
import { formatDateRange, formatINR } from '../../utils/format';
import type { Itinerary, TripDetail } from '../../types/trip';

const STATUS_TONE = { upcoming: 'primary', ongoing: 'success', completed: 'neutral' } as const;

const TABS = [
  { value: 'itinerary', label: 'Itinerary', icon: Route },
  { value: 'budget', label: 'Budget', icon: Wallet },
  { value: 'packing', label: 'Packing', icon: Luggage },
] as const;
type TabValue = (typeof TABS)[number]['value'];

/** Honest progress messages while the AI works (not AI output). */
const WORKING_STEPS = [
  'Reading your trip and travel style…',
  'Matching places to your interests…',
  'Balancing each day with your budget…',
  'Keeping the pace comfortable…',
  'Double-checking the plan…',
];

export default function TripDetailPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [itinerary, setItinerary] = useState<Itinerary | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'regenerate' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const autoStarted = useRef(false);
  const [savingBookmark, setSavingBookmark] = useState(false);

  const tab: TabValue = TABS.some((t) => t.value === params.get('tab')) ? (params.get('tab') as TabValue) : 'itinerary';
  const setTab = (value: TabValue) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (value === 'itinerary') n.delete('tab');
        else n.set('tab', value);
        return n;
      },
      { replace: true },
    );

  const load = useCallback(() => {
    setLoadError(null);
    Promise.all([fetchTrip(id), fetchItinerary(id)])
      .then(([t, it]) => {
        setTrip(t);
        setItinerary(it);
      })
      .catch((err) => setLoadError({ message: getErrorMessage(err), notFound: axios.isAxiosError(err) && err.response?.status === 404 }));
  }, [id]);

  useEffect(load, [load]);

  const generate = useCallback(async () => {
    setConfirm(null);
    setGenerating(true);
    setGenError(null);
    setEditing(false);
    try {
      const it = await generateItinerary(id);
      setItinerary(it);
      setTrip((t) => (t ? { ...t, hasItinerary: true } : t));
      toast.success('Your itinerary is ready!');
    } catch (err) {
      setGenError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  }, [id, toast]);

  // Arriving from "Create trip" (?generate=1): start once (ref guards React's dev double-mount).
  useEffect(() => {
    if (params.get('generate') === '1' && itinerary === null && !autoStarted.current) {
      autoStarted.current = true;
      setParams({}, { replace: true });
      void generate();
    }
  }, [params, itinerary, generate, setParams]);

  // Rotate the progress message while generating.
  useEffect(() => {
    if (!generating) return;
    setStep(0);
    const t = window.setInterval(() => setStep((s) => Math.min(s + 1, WORKING_STEPS.length - 1)), 4000);
    return () => window.clearInterval(t);
  }, [generating]);

  if (loadError) {
    return loadError.notFound ? (
      <EmptyState icon={Compass} title="Trip not found" description="It may have been deleted." action={<ButtonLink to="/trips">My trips</ButtonLink>} />
    ) : (
      <div className="space-y-3">
        <Alert variant="error">{loadError.message}</Alert>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </Button>
      </div>
    );
  }
  if (!trip || itinerary === undefined) return <FullPageLoader label="Loading trip" />;

  const budget = Number(trip.totalBudget);
  const estimated = itinerary ? Number(itinerary.totalEstimatedCost) : 0;
  const pct = budget > 0 ? Math.min(100, Math.round((estimated / budget) * 100)) : 0;
  const dates = formatDateRange(trip.startDate, trip.endDate);

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteTrip(id);
      toast.success('Trip deleted');
      navigate('/trips', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
      setDeleting(false);
      setConfirm(null);
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/trips" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> My trips
      </Link>

      {/* Header */}
      <section className="overflow-hidden rounded-[1.5rem] border border-line bg-white shadow-soft">
        <div className="relative h-40 bg-gradient-to-br from-primary to-primary-700 sm:h-52">
          {trip.image && <img src={trip.image.url} alt={trip.image.alt} className="h-full w-full object-cover opacity-90" />}
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent" />
          <div className="absolute right-5 bottom-4 left-5 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <Badge tone={STATUS_TONE[trip.status]}>{capitalize(trip.status)}</Badge>
              <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">{trip.title || trip.destinationName}</h1>
              {trip.title && <p className="text-sm text-white/80">{trip.destinationName}</p>}
            </div>
            {trip.destinationSlug && (
              <Link to={`/destinations/${trip.destinationSlug}`} className="text-sm text-white/90 underline-offset-4 hover:underline">
                Destination guide →
              </Link>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-4 p-5 text-sm sm:grid-cols-4">
          <Fact icon={CalendarDays} label="Dates" value={dates ?? 'Not set yet'} />
          <Fact icon={Clock} label="Duration" value={`${trip.durationDays} ${trip.durationDays === 1 ? 'day' : 'days'}`} />
          <Fact icon={Wallet} label="Budget" value={formatINR(trip.totalBudget)} />
          <Fact icon={Home} label="From" value={trip.startingCity ?? '—'} />
          <Fact icon={Users} label="Travellers" value={String(trip.travellers)} />
          {trip.travelStyle && <Fact icon={Compass} label="Style" value={capitalize(trip.travelStyle)} />}
          {trip.accommodationPreference && <Fact icon={Home} label="Stay" value={humanize(trip.accommodationPreference)} />}
          {trip.mood && <Fact icon={Sparkles} label="Mood" value={capitalize(trip.mood)} />}
        </dl>
        <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">
          <ButtonLink to={`/shivi?trip=${id}`} size="sm">
            <HeartHandshake className="h-4 w-4" aria-hidden /> Ask Shivi about this trip
          </ButtonLink>
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={trip.isSaved}
            loading={savingBookmark}
            onClick={async () => {
              const next = !trip.isSaved;
              setSavingBookmark(true);
              try {
                await setTripSaved(id, next);
                setTrip((t) => (t ? { ...t, isSaved: next } : t));
                toast.success(next ? 'Trip saved' : 'Removed from saved trips');
              } catch (err) {
                toast.error(getErrorMessage(err));
              } finally {
                setSavingBookmark(false);
              }
            }}
          >
            {trip.isSaved ? <BookmarkCheck className="h-4 w-4 text-primary" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
            {trip.isSaved ? 'Saved' : 'Save trip'}
          </Button>
          <ButtonLink to={`/trips/${id}/edit`} variant="secondary" size="sm">
            <Pencil className="h-4 w-4" aria-hidden /> Edit trip
          </ButtonLink>
          <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => setConfirm('delete')}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete
          </Button>
        </div>
      </section>

      {/* Tabs */}
      <div role="tablist" aria-label="Trip sections" className="flex gap-1 rounded-xl border border-line bg-white p-1 sm:w-fit">
        {TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            role="tab"
            id={`tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`panel-${value}`}
            onClick={() => setTab(value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-colors sm:flex-none ${
              tab === value ? 'bg-primary text-white' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === 'budget' && (
        <section id="panel-budget" role="tabpanel" aria-labelledby="tab-budget">
          <BudgetPanel tripId={id} />
        </section>
      )}
      {tab === 'packing' && (
        <section id="panel-packing" role="tabpanel" aria-labelledby="tab-packing">
          <PackingPanel tripId={id} />
        </section>
      )}

      {/* Itinerary */}
      <section
        id="panel-itinerary"
        role="tabpanel"
        aria-labelledby="tab-itinerary"
        hidden={tab !== 'itinerary'}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="itinerary-heading" className="text-xl font-semibold">
              Itinerary
            </h2>
            {itinerary && !generating && (
              <p className="text-xs text-muted">
                {itinerary.model ? 'AI-generated' : 'Edited'} · all costs are estimates, not live prices
              </p>
            )}
          </div>
          {itinerary && !generating && !editing && (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit plan
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setConfirm('regenerate')}>
                <Wand2 className="h-4 w-4" aria-hidden /> Regenerate
              </Button>
            </div>
          )}
        </div>

        {genError && !generating && (
          <Alert variant="error" title="We couldn't create the itinerary">
            {genError}
          </Alert>
        )}

        {generating ? (
          <Card className="flex flex-col items-center py-12 text-center" aria-live="polite">
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-white">
              <Sparkles className="h-6 w-6 animate-pulse" aria-hidden />
            </span>
            <h3 className="mt-4 font-semibold">Planning your days…</h3>
            <p className="mt-1 text-sm text-muted">{WORKING_STEPS[step]}</p>
            <p className="mt-3 text-xs text-muted">This usually takes 15–40 seconds.</p>
          </Card>
        ) : !itinerary ? (
          <EmptyState
            icon={Wand2}
            title="No itinerary yet"
            description="Let SAFAR's AI draft a realistic day-by-day plan from your budget, dates, interests and pace. You can edit everything afterwards."
            action={
              <Button onClick={generate}>
                <Sparkles className="h-4 w-4" aria-hidden /> Generate itinerary
              </Button>
            }
          />
        ) : editing ? (
          <ItineraryEditor
            itinerary={itinerary}
            saving={saving}
            onCancel={() => setEditing(false)}
            onSave={async (draft) => {
              setSaving(true);
              try {
                setItinerary(await saveItinerary(id, draft));
                setEditing(false);
                toast.success('Itinerary saved');
              } catch (err) {
                toast.error(getErrorMessage(err));
              } finally {
                setSaving(false);
              }
            }}
          />
        ) : (
          <>
            <Card>
              <p className="text-ink/85">{itinerary.summary}</p>
              <div className="mt-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">Estimated total</span>
                  <span className="font-semibold">
                    {formatINR(estimated)} <span className="font-normal text-muted">of {formatINR(budget)}</span>
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-100" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of budget used by the plan">
                  <div className={`h-full rounded-full ${estimated > budget ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            </Card>
            <ItineraryDays days={itinerary.days} />
          </>
        )}
      </section>

      <Modal
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title="Delete this trip?"
        description="This permanently removes the trip and its itinerary. It can't be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={deleting}>
              Keep trip
            </Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={handleDelete} loading={deleting}>
              Delete trip
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{trip.title || trip.destinationName}</p>
      </Modal>

      <Modal
        open={confirm === 'regenerate'}
        onClose={() => setConfirm(null)}
        title="Regenerate the itinerary?"
        description="A fresh AI plan will replace the current one, including any edits you made. If generation fails, your current plan is kept."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button onClick={generate}>
              <Wand2 className="h-4 w-4" aria-hidden /> Regenerate
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Tip: edit the trip first if you want a different budget, pace or dates.</p>
      </Modal>
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}
